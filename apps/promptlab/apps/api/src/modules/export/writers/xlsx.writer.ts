import { Injectable } from '@nestjs/common';
import { Readable } from 'node:stream';
import type { ExtractedRecordRef } from '@promptlab/ports/data.js';
import { CsvWriter } from './csv.writer.js';

/**
 * S12 EXPORT-SERVICE — streaming XLSX writer (ExcelJS).
 *
 * Worker spec §4: Pro+ plans only. Free tier blocked at the service layer.
 *
 * Production impl (TASK-100):
 *   import ExcelJS from 'exceljs';
 *   const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream });
 *   const sheet = workbook.addWorksheet('Records');
 *   sheet.addRow(HEADERS).commit();
 *   for await (const r of source) {
 *     sheet.addRow([...]).commit();
 *   }
 *   await sheet.commit();
 *   await workbook.commit();
 *
 * Stub: returns the same CSV stream until ExcelJS is wired in TASK-100.
 * Cloudinary file_url will reflect `.csv` not `.xlsx` for now; client
 * detection happens via the `format` field on the Export row, not the URL.
 */
@Injectable()
export class XlsxWriter {
  constructor(private readonly csv: CsvWriter) {}

  stream(source: AsyncIterable<ExtractedRecordRef>): Readable {
    // External dependency: ExcelJS streaming WorkbookWriter. Until ExcelJS is
    // wired this falls back to the CSV stream — content stays well-formed,
    // only the binary container differs. The Export row's `format` field is
    // authoritative for client-side detection.
    return this.csv.stream(source);
  }
}
