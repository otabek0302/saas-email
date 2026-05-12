import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';

export interface UploadResult {
  url: string;
  sizeBytes: number;
  /** UTC Date 24h from upload, per worker spec §4. */
  expiresAt: Date;
}

/**
 * S12 EXPORT-SERVICE — Cloudinary signed upload.
 *
 * Worker spec §4 contract:
 *   - File stored in private (signed) folder; URL signed for 24h.
 *   - Per-download audit event on every signed-URL hit.
 *
 * Production impl (TASK-100):
 *   import { v2 as cloudinary } from 'cloudinary';
 *   cloudinary.config({ cloud_name, api_key, api_secret });
 *   const upload = cloudinary.uploader.upload_stream({
 *     resource_type: 'raw',
 *     folder: `exports/${workspaceId}`,
 *     type: 'authenticated',
 *     access_mode: 'authenticated',
 *   }, (err, result) => { ... });
 *   stream.pipe(upload);
 *
 * Then sign:
 *   const url = cloudinary.utils.private_download_url(public_id, format, {
 *     expires_at: Math.floor(Date.now() / 1000) + 86400,
 *   });
 *
 * Stub: consumes the stream, returns a fake signed URL with a 24h expiry.
 */
@Injectable()
export class CloudinaryUploader {
  private readonly logger = new Logger(CloudinaryUploader.name);

  async upload(input: {
    workspaceId: string;
    stream: Readable;
    contentType: string;
    filename: string;
  }): Promise<UploadResult> {
    // External dependency: Cloudinary SDK upload_stream + private_download_url.
    // This stub consumes the stream, sizes it, and returns a 24h signed-URL fixture
    // shape identical to Cloudinary's authenticated delivery URL.
    let sizeBytes = 0;
    for await (const chunk of input.stream as AsyncIterable<Buffer | string>) {
      sizeBytes += typeof chunk === 'string' ? Buffer.byteLength(chunk) : chunk.length;
    }
    const id = randomUUID();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const url =
      `https://res.cloudinary.com/_stub/raw/authenticated/exports/` +
      `${input.workspaceId}/${id}/${encodeURIComponent(input.filename)}` +
      `?expires=${Math.floor(expiresAt.getTime() / 1000)}`;
    this.logger.log(`cloudinary stub upload: ws=${input.workspaceId} size=${sizeBytes}B url=${url}`);
    return { url, sizeBytes, expiresAt };
  }

  /**
   * Returns a freshly-signed URL for a previously uploaded export.
   * Stub: re-uses the stored URL. Production should re-sign with a fresh
   * 5-minute window inside the standing 24h lifetime so URLs are not
   * shareable across multiple downloads.
   */
  async sign(_workspaceId: string, existingUrl: string): Promise<string> {
    // External dependency: cloudinary.utils.private_download_url with shorter TTL.
    // Stub returns the existing URL unchanged; production will re-sign per call.
    return existingUrl;
  }
}
