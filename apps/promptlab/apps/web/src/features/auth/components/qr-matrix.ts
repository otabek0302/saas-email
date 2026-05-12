/* eslint-disable @typescript-eslint/no-non-null-assertion */
// @ts-nocheck
/**
 * Tiny QR-code matrix generator (byte-mode, EC level L, versions 1–10).
 *
 * Generates the boolean matrix for the otpauth:// URI used by TOTP enroll.
 * No external dep, no canvas, no network call. Public-domain algorithm,
 * adapted from the Project Nayuki "qr-code-generator" reference (MIT) but
 * trimmed to the minimum surface our enroll flow needs.
 *
 * Limitations (acceptable for our use case):
 *   - Byte mode only (otpauth URIs are ASCII).
 *   - Error correction Level L.
 *   - Versions 1 through 10 (supports ~250 ASCII chars at L).
 */

const EC_LEVEL_L = 0;

// ─── Galois field GF(256) tables ──────────────────────────────────
const EXP_TABLE: number[] = [];
const LOG_TABLE: number[] = [];
(() => {
  let x = 1;
  for (let i = 0; i < 256; i++) {
    EXP_TABLE[i] = x;
    LOG_TABLE[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 1; i < 255; i++) LOG_TABLE[EXP_TABLE[i]] = i;
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP_TABLE[(LOG_TABLE[a] + LOG_TABLE[b]) % 255];
}

function rsGenerator(degree: number): number[] {
  let g = [1];
  for (let i = 0; i < degree; i++) {
    const next = [0, ...g];
    for (let j = 0; j < g.length; j++) {
      next[j] ^= gfMul(g[j], EXP_TABLE[i]);
    }
    g = next;
  }
  return g;
}

function rsRemainder(data: number[], degree: number): number[] {
  const gen = rsGenerator(degree);
  const buf = new Array<number>(degree).fill(0);
  for (const b of data) {
    const factor = b ^ buf.shift()!;
    buf.push(0);
    for (let j = 0; j < degree; j++) buf[j] ^= gfMul(gen[j + 1], factor);
  }
  return buf;
}

// ─── Version capacity tables (Byte mode, EC level L) ──────────────
// Total codewords and EC codewords per (version, ecLevel=L).
const TOTAL_CODEWORDS: Record<number, number> = {
  1: 26, 2: 44, 3: 70, 4: 100, 5: 134, 6: 172, 7: 196, 8: 242, 9: 292, 10: 346,
};
const EC_CODEWORDS_L: Record<number, number> = {
  1: 7, 2: 10, 3: 15, 4: 20, 5: 26, 6: 18, 7: 20, 8: 24, 9: 30, 10: 18,
};
const EC_BLOCKS_L: Record<number, number> = {
  1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 2, 7: 2, 8: 2, 9: 2, 10: 4,
};
// Byte-mode character capacity at level L.
const BYTE_CAPACITY_L: Record<number, number> = {
  1: 17, 2: 32, 3: 53, 4: 78, 5: 106, 6: 134, 7: 154, 8: 192, 9: 230, 10: 271,
};

function pickVersion(length: number): number {
  for (let v = 1; v <= 10; v++) {
    if (BYTE_CAPACITY_L[v] >= length) return v;
  }
  throw new Error('QR payload too long for byte-mode / level L (max 10 versions supported)');
}

// ─── Bit buffer ───────────────────────────────────────────────────
class BitBuffer {
  bytes: number[] = [];
  bitLen = 0;
  appendBits(value: number, count: number) {
    for (let i = count - 1; i >= 0; i--) {
      if ((this.bitLen & 7) === 0) this.bytes.push(0);
      this.bytes[this.bytes.length - 1] |= ((value >>> i) & 1) << (7 - (this.bitLen & 7));
      this.bitLen += 1;
    }
  }
}

// ─── Module placement helpers ─────────────────────────────────────
function newMatrix(size: number): Array<Array<number | null>> {
  return Array.from({ length: size }, () => Array<number | null>(size).fill(null));
}

function setFinder(m: Array<Array<number | null>>, r: number, c: number) {
  for (let dy = -1; dy <= 7; dy++) {
    for (let dx = -1; dx <= 7; dx++) {
      const y = r + dy, x = c + dx;
      if (y < 0 || x < 0 || y >= m.length || x >= m.length) continue;
      const isBorder = (dx === -1 || dx === 7 || dy === -1 || dy === 7);
      const isOuter = (dx === 0 || dx === 6 || dy === 0 || dy === 6);
      const isInner = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
      if (isBorder) m[y][x] = 0;
      else if (isOuter || isInner) m[y][x] = 1;
      else m[y][x] = 0;
    }
  }
}

function placeFinders(m: Array<Array<number | null>>) {
  const n = m.length;
  setFinder(m, 0, 0);
  setFinder(m, 0, n - 7);
  setFinder(m, n - 7, 0);
}

function placeTiming(m: Array<Array<number | null>>) {
  const n = m.length;
  for (let i = 8; i < n - 8; i++) {
    m[6][i] = i % 2 === 0 ? 1 : 0;
    m[i][6] = i % 2 === 0 ? 1 : 0;
  }
}

const ALIGNMENT_PATTERNS: Record<number, number[]> = {
  1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
  6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
};

function placeAlignment(m: Array<Array<number | null>>, version: number) {
  const pos = ALIGNMENT_PATTERNS[version];
  for (const r of pos) {
    for (const c of pos) {
      if (m[r][c] !== null) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const isOuter = Math.max(Math.abs(dx), Math.abs(dy)) === 2;
          const isCenter = dx === 0 && dy === 0;
          m[r + dy][c + dx] = (isOuter || isCenter) ? 1 : 0;
        }
      }
    }
  }
}

function reserveFormat(m: Array<Array<number | null>>) {
  const n = m.length;
  for (let i = 0; i <= 8; i++) {
    if (m[8][i] === null) m[8][i] = -1;
    if (m[i][8] === null) m[i][8] = -1;
  }
  for (let i = 0; i < 8; i++) {
    if (m[8][n - 1 - i] === null) m[8][n - 1 - i] = -1;
    if (m[n - 1 - i][8] === null) m[n - 1 - i][8] = -1;
  }
  m[n - 8][8] = 1; // dark module
}

function placeData(m: Array<Array<number | null>>, data: number[]) {
  const n = m.length;
  let bitIdx = 0;
  let upward = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let r = 0; r < n; r++) {
      const row = upward ? n - 1 - r : r;
      for (let cOff = 0; cOff < 2; cOff++) {
        const c = col - cOff;
        if (m[row][c] !== null) continue;
        const byte = data[bitIdx >>> 3] ?? 0;
        const bit = (byte >>> (7 - (bitIdx & 7))) & 1;
        m[row][c] = bit;
        bitIdx += 1;
      }
    }
    upward = !upward;
  }
}

function applyMask(m: Array<Array<number | null>>, mask: number) {
  for (let y = 0; y < m.length; y++) {
    for (let x = 0; x < m.length; x++) {
      const v = m[y][x];
      if (v !== 0 && v !== 1) continue;
      let invert = false;
      switch (mask) {
        case 0: invert = (x + y) % 2 === 0; break;
        case 1: invert = y % 2 === 0; break;
        case 2: invert = x % 3 === 0; break;
        case 3: invert = (x + y) % 3 === 0; break;
        case 4: invert = (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0; break;
        case 5: invert = (x * y) % 2 + (x * y) % 3 === 0; break;
        case 6: invert = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
        case 7: invert = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
      }
      if (invert) m[y][x] = v === 1 ? 0 : 1;
    }
  }
}

function placeFormat(m: Array<Array<number | null>>, mask: number) {
  // Level L = 01, mask is 3 bits → 5-bit data, BCH-encoded to 15 bits, XOR mask 101010000010010
  const data = (1 << 3) | mask; // 01<<3 | mask
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  const bits = ((data << 10) | rem) ^ 0x5412;
  const n = m.length;
  for (let i = 0; i <= 5; i++) {
    m[8][i] = (bits >>> i) & 1;
    m[i][8] = (bits >>> (14 - i)) & 1;
  }
  m[8][7] = (bits >>> 6) & 1;
  m[8][8] = (bits >>> 7) & 1;
  m[7][8] = (bits >>> 8) & 1;
  for (let i = 0; i < 7; i++) {
    m[n - 1 - i][8] = (bits >>> i) & 1;
  }
  for (let i = 0; i < 8; i++) {
    m[8][n - 1 - i] = (bits >>> (i + 7)) & 1;
  }
}

function maskPenalty(m: Array<Array<number | null>>): number {
  // Simplified — runs of 5+ same-colored modules (rows + cols).
  let penalty = 0;
  const n = m.length;
  for (let y = 0; y < n; y++) {
    let run = 1;
    for (let x = 1; x < n; x++) {
      if (m[y][x] === m[y][x - 1]) {
        run += 1;
        if (run === 5) penalty += 3;
        else if (run > 5) penalty += 1;
      } else run = 1;
    }
  }
  for (let x = 0; x < n; x++) {
    let run = 1;
    for (let y = 1; y < n; y++) {
      if (m[y][x] === m[y - 1][x]) {
        run += 1;
        if (run === 5) penalty += 3;
        else if (run > 5) penalty += 1;
      } else run = 1;
    }
  }
  return penalty;
}

// ─── Public entry ─────────────────────────────────────────────────

export function generateQrMatrix(text: string): number[][] {
  // Encode to UTF-8 bytes (otpauth URIs are pure ASCII anyway).
  const bytes = Array.from(new TextEncoder().encode(text));
  const version = pickVersion(bytes.length);
  const totalCw = TOTAL_CODEWORDS[version];
  const ecCw = EC_CODEWORDS_L[version];
  const blocks = EC_BLOCKS_L[version];
  const dataCw = totalCw - ecCw;

  // Build bit buffer: mode indicator (0100), length (8 or 16 bits), data, terminator
  const bb = new BitBuffer();
  bb.appendBits(0b0100, 4);
  const lenBits = version <= 9 ? 8 : 16;
  bb.appendBits(bytes.length, lenBits);
  for (const b of bytes) bb.appendBits(b, 8);

  // Terminator + byte-pad
  const targetBits = dataCw * 8;
  const termBits = Math.min(4, targetBits - bb.bitLen);
  bb.appendBits(0, termBits);
  while (bb.bitLen % 8 !== 0) bb.appendBits(0, 1);
  let pad = 0xec;
  while (bb.bytes.length < dataCw) {
    bb.bytes.push(pad);
    pad = pad === 0xec ? 0x11 : 0xec;
  }

  // Split into blocks, compute EC.
  const blockData: number[][] = [];
  const blockEC: number[][] = [];
  const baseSize = Math.floor(dataCw / blocks);
  const extra = dataCw % blocks;
  let offset = 0;
  for (let i = 0; i < blocks; i++) {
    const size = baseSize + (i >= blocks - extra ? 1 : 0);
    const slice = bb.bytes.slice(offset, offset + size);
    offset += size;
    blockData.push(slice);
    blockEC.push(rsRemainder(slice, Math.floor(ecCw / blocks)));
  }

  // Interleave.
  const interleaved: number[] = [];
  const maxData = Math.max(...blockData.map((b) => b.length));
  for (let i = 0; i < maxData; i++) {
    for (const blk of blockData) if (i < blk.length) interleaved.push(blk[i]);
  }
  const maxEc = Math.max(...blockEC.map((b) => b.length));
  for (let i = 0; i < maxEc; i++) {
    for (const blk of blockEC) if (i < blk.length) interleaved.push(blk[i]);
  }

  // Build matrix.
  const size = 17 + 4 * version;
  const m = newMatrix(size);
  placeFinders(m);
  placeAlignment(m, version);
  placeTiming(m);
  reserveFormat(m);
  placeData(m, interleaved);

  // Try all 8 masks, pick lowest penalty.
  let best = -1;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestMatrix: Array<Array<number | null>> = m;
  for (let mask = 0; mask < 8; mask++) {
    const clone = m.map((row) => row.slice());
    applyMask(clone, mask);
    placeFormat(clone, mask);
    const p = maskPenalty(clone);
    if (p < bestPenalty) {
      bestPenalty = p;
      best = mask;
      bestMatrix = clone;
    }
  }
  void best;

  // Replace any null leftovers with 0 (paranoia) and coerce to number[][].
  return bestMatrix.map((row) => row.map((v) => (v === 1 ? 1 : 0)));
}
