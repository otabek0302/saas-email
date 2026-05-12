import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * S1 IDENTITY — KMS envelope encryption adapter (dev/local).
 *
 * AES-256-GCM with a per-record Data Encryption Key (DEK). The DEK
 * itself is encrypted by a Key Encryption Key (KEK) sourced from
 * KMS_KEK env var. In production, replace this with a real KMS
 * (AWS KMS / GCP KMS) by swapping the wrapDek / unwrapDek paths.
 *
 * Envelope format:
 *   ciphertext = iv(12) || tag(16) || encrypted(...)
 *   dek        = iv_kek(12) || tag_kek(16) || encrypted_dek(32)
 *
 * Calling code stores ciphertext + dek alongside each record.
 */
@Injectable()
export class KmsAdapter {
  private readonly kek: Buffer;

  constructor() {
    const raw = process.env['KMS_KEK'] ?? '';
    if (raw.length >= 32) {
      this.kek = Buffer.from(raw.slice(0, 32), 'utf8');
    } else {
      // Dev fallback — deterministic so dev DB stays decryptable
      // across restarts. In prod KMS_KEK must be a 32+ char secret.
      this.kek = Buffer.from('promptlab-dev-kek-32-bytes-pad!!', 'utf8');
    }
  }

  async encrypt(plaintext: Buffer): Promise<{ ciphertext: Buffer; dek: Buffer }> {
    const dek = randomBytes(32);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', dek, iv);
    const enc = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    const ciphertext = Buffer.concat([iv, tag, enc]);

    const dekIv = randomBytes(12);
    const dekCipher = createCipheriv('aes-256-gcm', this.kek, dekIv);
    const encDek = Buffer.concat([dekCipher.update(dek), dekCipher.final()]);
    const dekTag = dekCipher.getAuthTag();
    const wrappedDek = Buffer.concat([dekIv, dekTag, encDek]);

    return { ciphertext, dek: wrappedDek };
  }

  async decrypt(input: { ciphertext: Buffer; dek: Buffer }): Promise<Buffer> {
    const dekIv = input.dek.subarray(0, 12);
    const dekTag = input.dek.subarray(12, 28);
    const encDek = input.dek.subarray(28);
    const dekDecipher = createDecipheriv('aes-256-gcm', this.kek, dekIv);
    dekDecipher.setAuthTag(dekTag);
    const dek = Buffer.concat([dekDecipher.update(encDek), dekDecipher.final()]);

    const iv = input.ciphertext.subarray(0, 12);
    const tag = input.ciphertext.subarray(12, 28);
    const enc = input.ciphertext.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', dek, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]);
  }
}
