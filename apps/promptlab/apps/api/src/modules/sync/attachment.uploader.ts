import { Injectable, Logger } from '@nestjs/common';

/**
 * AttachmentUploader — uploads parsed attachment bytes to Cloudinary
 * (or any blob store) and returns the resulting URL for persistence.
 *
 * Stored in `raw_emails.attachments` as JSON:
 *   [{ filename, mime, size, cloudinary_url, public_id }, ...]
 *
 * SECURITY:
 *   - Uploaded URLs use Cloudinary signed-delivery — no public listing.
 *   - public_id encodes workspaceId + rawEmailId so deletion of the
 *     workspace cascades cleanly via `cloudinary.api.delete_resources_by_prefix`.
 *
 * STUBBED: real upload swapped in by TASK-070 once we wire credentials.
 */
export interface UploadedAttachment {
  filename: string;
  mime: string;
  size: number;
  /// Signed URL (Cloudinary delivery URL with auth_token).
  url: string;
  /// Cloudinary public_id — used for delete + transformations.
  publicId: string;
}

@Injectable()
export class AttachmentUploader {
  private readonly logger = new Logger(AttachmentUploader.name);

  /**
   * Upload one attachment. Returns the metadata to persist into
   * `raw_emails.attachments` JSON column.
   */
  async upload(input: {
    workspaceId: string;
    rawEmailId: string;
    filename: string;
    mime: string;
    data: Buffer;
  }): Promise<UploadedAttachment> {
    // TODO(TASK-070): real Cloudinary upload via upload_stream:
    //   cloudinary.uploader.upload_stream(
    //     { folder: `workspaces/${workspaceId}/${rawEmailId}`,
    //       resource_type: 'auto',
    //       use_filename: true,
    //       unique_filename: true,
    //     },
    //     callback,
    //   ).end(data)
    this.logger.debug(
      `AttachmentUploader.upload (stub) — workspace=${input.workspaceId} email=${input.rawEmailId} file=${input.filename}`,
    );
    const publicId = `workspaces/${input.workspaceId}/${input.rawEmailId}/${input.filename}`;
    return {
      filename: input.filename,
      mime: input.mime,
      size: input.data.length,
      url: `https://res.cloudinary.com/stub/raw/upload/${publicId}`,
      publicId,
    };
  }

  /** Delete all attachments for a workspace (Process A — workspace deletion). */
  async deleteForWorkspace(workspaceId: string): Promise<void> {
    // TODO(TASK-070): cloudinary.api.delete_resources_by_prefix(`workspaces/${workspaceId}/`)
    this.logger.debug(`AttachmentUploader.deleteForWorkspace (stub) — workspace=${workspaceId}`);
  }

  /** Delete attachments for a single raw email (retention expiry). */
  async deleteForRawEmail(workspaceId: string, rawEmailId: string): Promise<void> {
    // TODO(TASK-070): delete_resources_by_prefix(`workspaces/${workspaceId}/${rawEmailId}/`)
    this.logger.debug(`AttachmentUploader.deleteForRawEmail (stub) — workspace=${workspaceId} email=${rawEmailId}`);
  }
}
