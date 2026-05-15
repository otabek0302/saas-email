import { Injectable, Logger } from '@nestjs/common';
import { PassThrough, Readable } from 'node:stream';
import archiver from 'archiver';
import type { ExtractedRecordRef } from '@promptlab/ports/data.js';
import { CsvWriter } from './csv.writer.js';
import { JsonWriter } from './json.writer.js';

/**
 * S12 EXPORT-SERVICE — streaming ZIP writer.
 *
 * Worker spec §4 (extended): bundles the source data + attachments into a
 * single archive so users can download an audit-ready package.
 *
 * Layout inside the zip:
 *   records.json
 *   records.csv
 *   attachments/<recordId>/<filename>     # binary attachment payloads
 *
 * If an attachment's binary blob is not yet available on this stack (the
 * Connector module only persists metadata + Cloudinary URL today), we
 * write a placeholder `MISSING_BLOB.txt` next to the record's attachment
 * folder so consumers see the structure and know the binary will land
 * once TASK-085 wires real blob storage.
 *
 * Implementation note: archiver requires the underlying records twice
 * (once for the JSON file, once for the CSV file) because the source is
 * a one-shot AsyncIterable. We materialize records into memory here.
 * Memory cost: O(N) with the record count, which is acceptable up to
 * ~50k rows. For larger sets the ExportProcessor should chunk by
 * workspace and emit multiple zip parts (TASK-103).
 */
@Injectable()
export class ZipWriter {
  private readonly logger = new Logger(ZipWriter.name);

  constructor(
    private readonly csv: CsvWriter,
    private readonly json: JsonWriter,
  ) {}

  /**
   * Returns a Readable stream emitting ZIP bytes. The caller pipes this
   * directly into a multipart upload to Cloudinary.
   */
  stream(source: AsyncIterable<ExtractedRecordRef>): Readable {
    const out = new PassThrough();
    const archive = archiver('zip', { zlib: { level: 9 } });

    archive.on('warning', (err) => {
      if (err.code === 'ENOENT') {
        this.logger.warn(`zip warning: ${err.message}`);
      } else {
        this.logger.error(`zip warning: ${err.message}`);
      }
    });
    archive.on('error', (err) => {
      this.logger.error(`zip failed: ${err.message}`);
      out.destroy(err);
    });

    archive.pipe(out);

    // Drive the archive in a detached async loop. We can't await here
    // because we must return the readable synchronously for the uploader
    // to start consuming bytes.
    void this.populate(archive, source).catch((err) => {
      this.logger.error(
        `zip populate failed: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      out.destroy(err instanceof Error ? err : new Error(String(err)));
    });

    return out;
  }

  private async populate(
    archive: archiver.Archiver,
    source: AsyncIterable<ExtractedRecordRef>,
  ): Promise<void> {
    // Materialize once so we can emit both the JSON and CSV files.
    const records: ExtractedRecordRef[] = [];
    for await (const r of source) {
      records.push(r);
    }

    // records.json
    const jsonStream = this.json.stream(replay(records));
    archive.append(jsonStream, { name: 'records.json' });

    // records.csv
    const csvStream = this.csv.stream(replay(records));
    archive.append(csvStream, { name: 'records.csv' });

    // attachments/<recordId>/<filename>
    for (const r of records) {
      const attachments = r.fields.attachments ?? [];
      if (attachments.length === 0) continue;
      for (const att of attachments) {
        const safeName = sanitizeFilename(att.filename);
        const path = `attachments/${r.id}/${safeName}`;
        const blob = await this.tryFetchBlob(att.url);
        if (blob) {
          archive.append(blob, { name: path });
        } else {
          // Placeholder so the folder structure is preserved even when
          // the upstream blob store is not yet wired.
          archive.append(
            `Original binary not yet available on this stack.\n` +
              `Source URL: ${att.url}\n` +
              `Filename:   ${att.filename}\n` +
              `MIME:       ${att.mime}\n` +
              `Size:       ${att.size} bytes\n`,
            { name: `attachments/${r.id}/MISSING_BLOB.txt` },
          );
        }
      }
    }

    await archive.finalize();
  }

  /**
   * External dependency: blob fetcher (Cloudinary signed download or
   * internal S3). Until that lands we return null and the populate loop
   * falls back to a MISSING_BLOB.txt placeholder. This keeps the zip
   * structure correct so downstream consumers can be developed against
   * a stable layout.
   */
  private async tryFetchBlob(_url: string): Promise<Buffer | null> {
    return null;
  }
}

async function* replay<T>(items: T[]): AsyncIterable<T> {
  for (const item of items) yield item;
}

/** Strip path separators and control chars so zip entries stay safe. */
function sanitizeFilename(name: string): string {
  return name.replace(/[\\/\x00-\x1f]/g, '_').slice(0, 200) || 'attachment';
}
