/**
 * Zero-dependency QR Code Model 2 generator (Byte mode, Error Correction Level L,
 * Versions 1–6 supporting up to 134 UTF-8 bytes — ideal for recipe URLs).
 *
 * Implements ISO/IEC 18004:
 * - Byte mode (0100) + 8-bit character count indicator
 * - Reed-Solomon ECC over GF(256) with primitive polynomial 0x11D
 * - Multi-block interleaving (Version 6 Level L uses 2 blocks)
 * - Finder, separator, alignment, timing, dark module, and BCH(15,5) format info
 * - All 8 mask patterns evaluated with standard penalty rules (N1–N4)
 */

export interface QrMatrixResult {
  modules: boolean[][];
  size: number;
  version: number;
  svgPath: string;
}

interface VersionSpec {
  version: number;
  size: number;
  maxBytes: number;
  dataCodewords: number;
  ecCodewordsPerBlock: number;
  blocks: number;
  alignmentCenters: readonly number[];
}

const VERSION_SPECS: readonly VersionSpec[] = [
  {
    version: 1,
    size: 21,
    maxBytes: 17,
    dataCodewords: 19,
    ecCodewordsPerBlock: 7,
    blocks: 1,
    alignmentCenters: [],
  },
  {
    version: 2,
    size: 25,
    maxBytes: 32,
    dataCodewords: 34,
    ecCodewordsPerBlock: 10,
    blocks: 1,
    alignmentCenters: [6, 18],
  },
  {
    version: 3,
    size: 29,
    maxBytes: 53,
    dataCodewords: 55,
    ecCodewordsPerBlock: 15,
    blocks: 1,
    alignmentCenters: [6, 22],
  },
  {
    version: 4,
    size: 33,
    maxBytes: 78,
    dataCodewords: 80,
    ecCodewordsPerBlock: 20,
    blocks: 1,
    alignmentCenters: [6, 26],
  },
  {
    version: 5,
    size: 37,
    maxBytes: 106,
    dataCodewords: 108,
    ecCodewordsPerBlock: 26,
    blocks: 1,
    alignmentCenters: [6, 30],
  },
  {
    version: 6,
    size: 41,
    maxBytes: 134,
    dataCodewords: 136,
    ecCodewordsPerBlock: 18,
    blocks: 2,
    alignmentCenters: [6, 34],
  },
];

export const MAX_QR_BYTE_LENGTH =
  VERSION_SPECS[VERSION_SPECS.length - 1].maxBytes;

// Precomputed GF(256) exp and log tables for primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11D)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function encodeUtf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function selectVersionSpec(byteLength: number): VersionSpec {
  for (const spec of VERSION_SPECS) {
    if (byteLength <= spec.maxBytes) {
      return spec;
    }
  }
  throw new RangeError(
    `QR payload exceeds maximum capacity of ${MAX_QR_BYTE_LENGTH} bytes (got ${byteLength}).`
  );
}

function buildDataCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Mode indicator: Byte mode = 0100
  pushBits(0b0100, 4);
  // Character count indicator: 8 bits for Versions 1–9
  pushBits(bytes.length, 8);
  // Payload bytes
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8);
  }

  const totalDataBits = spec.dataCodewords * 8;
  // Terminator: up to 4 zero bits
  const terminatorLen = Math.min(4, totalDataBits - bits.length);
  for (let i = 0; i < terminatorLen; i++) {
    bits.push(0);
  }
  // Pad to byte boundary
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const codewords = new Uint8Array(spec.dataCodewords);
  const byteCount = bits.length / 8;
  for (let i = 0; i < byteCount; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | bits[i * 8 + b];
    }
    codewords[i] = byte;
  }

  // Pad remaining codewords with alternating 0xEC and 0x11
  const padBytes = [0xec, 0x11];
  for (let i = byteCount, p = 0; i < spec.dataCodewords; i++, p++) {
    codewords[i] = padBytes[p & 1];
  }

  return codewords;
}

function buildFinalCodewords(
  dataCodewords: Uint8Array,
  spec: VersionSpec
): Uint8Array {
  const dataPerBlock = spec.dataCodewords / spec.blocks;
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];

  for (let b = 0; b < spec.blocks; b++) {
    const start = b * dataPerBlock;
    const block = dataCodewords.subarray(start, start + dataPerBlock);
    dataBlocks.push(block);
    ecBlocks.push(rsComputeEcc(block, spec.ecCodewordsPerBlock));
  }

  const totalLen =
    spec.dataCodewords + spec.blocks * spec.ecCodewordsPerBlock;
  const result = new Uint8Array(totalLen);
  let offset = 0;

  for (let i = 0; i < dataPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      result[offset++] = dataBlocks[b][i];
    }
  }
  for (let i = 0; i < spec.ecCodewordsPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      result[offset++] = ecBlocks[b][i];
    }
  }

  return result;
}

function createFunctionMatrix(spec: VersionSpec): {
  modules: boolean[][];
  isFunction: boolean[][];
} {
  const { size, alignmentCenters, version } = spec;
  const modules: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );

  const setFunc = (row: number, col: number, dark: boolean) => {
    if (row >= 0 && row < size && col >= 0 && col < size) {
      modules[row][col] = dark;
      isFunction[row][col] = true;
    }
  };

  // Finder patterns + 1-module white separators at top-left, top-right, bottom-left
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter =
          dr >= 0 &&
          dr <= 6 &&
          dc >= 0 &&
          dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6);
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inOuter || inCenter);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns (Versions 2–6)
  for (const rCenter of alignmentCenters) {
    for (const cCenter of alignmentCenters) {
      // Skip corners that overlap finder patterns
      if (
        (rCenter === 6 && cCenter === 6) ||
        (rCenter === 6 && cCenter === size - 7) ||
        (rCenter === size - 7 && cCenter === 6)
      ) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(rCenter + dr, cCenter + dc, dist !== 1);
        }
      }
    }
  }

  // Reserve format info strips (filled after mask selection)
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = size - 8; i < size; i++) {
    setFunc(8, i, false);
  }
  for (let i = size - 7; i < size; i++) {
    setFunc(i, 8, false);
  }

  // Fixed dark module at (4 * version + 9, 8)
  setFunc(4 * version + 9, 8, true);

  return { modules, isFunction };
}

function placeDataBits(
  modules: boolean[][],
  isFunction: boolean[][],
  codewords: Uint8Array
): void {
  const size = modules.length;
  const totalBits = codewords.length * 8;
  let bitIndex = 0;
  let upward = true;

  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5; // skip vertical timing column

    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const col = rightCol - dx;
        if (isFunction[row][col]) continue;
        let dark = false;
        if (bitIndex < totalBits) {
          const byte = codewords[bitIndex >>> 3];
          dark = ((byte >>> (7 - (bitIndex & 7))) & 1) === 1;
          bitIndex++;
        }
        modules[row][col] = dark;
      }
    }

    upward = !upward;
  }
}

function maskCondition(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    case 7:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function computeFormatBits(mask: number): number {
  // Error Correction Level L format indicator = 01
  const data = (0b01 << 3) | (mask & 0b111);
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function drawFormatInfo(modules: boolean[][], mask: number): void {
  const size = modules.length;
  const bits = computeFormatBits(mask);

  // Copy 1: around top-left finder
  for (let i = 0; i <= 5; i++) {
    modules[i][8] = ((bits >>> i) & 1) === 1;
  }
  modules[7][8] = ((bits >>> 6) & 1) === 1;
  modules[8][8] = ((bits >>> 7) & 1) === 1;
  modules[8][7] = ((bits >>> 8) & 1) === 1;
  for (let i = 9; i < 15; i++) {
    modules[8][14 - i] = ((bits >>> i) & 1) === 1;
  }

  // Copy 2: top-right and bottom-left strips
  for (let i = 0; i < 8; i++) {
    modules[8][size - 1 - i] = ((bits >>> i) & 1) === 1;
  }
  for (let i = 8; i < 15; i++) {
    modules[size - 15 + i][8] = ((bits >>> i) & 1) === 1;
  }
}

function evaluatePenalty(modules: boolean[][]): number {
  const size = modules.length;
  let penalty = 0;

  // N1: 5 or more consecutive modules of same color in rows and columns
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // N2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const color = modules[r][c];
      if (
        modules[r][c + 1] === color &&
        modules[r + 1][c] === color &&
        modules[r + 1][c + 1] === color
      ) {
        penalty += 3;
      }
    }
  }

  // N3: finder-like 1:1:3:1:1 patterns with 4 light modules on either side
  const isPattern = (arr: boolean[], start: number): boolean => {
    const p1 =
      arr[start] &&
      !arr[start + 1] &&
      arr[start + 2] &&
      arr[start + 3] &&
      arr[start + 4] &&
      !arr[start + 5] &&
      arr[start + 6] &&
      !arr[start + 7] &&
      !arr[start + 8] &&
      !arr[start + 9] &&
      !arr[start + 10];
    if (p1) return true;
    return (
      !arr[start] &&
      !arr[start + 1] &&
      !arr[start + 2] &&
      !arr[start + 3] &&
      arr[start + 4] &&
      !arr[start + 5] &&
      arr[start + 6] &&
      arr[start + 7] &&
      arr[start + 8] &&
      !arr[start + 9] &&
      arr[start + 10]
    );
  };

  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - 11; c++) {
      if (isPattern(modules[r], c)) penalty += 40;
    }
  }
  const colBuf = new Array<boolean>(size);
  for (let c = 0; c < size; c++) {
    for (let r = 0; r < size; r++) colBuf[r] = modules[r][c];
    for (let r = 0; r <= size - 11; r++) {
      if (isPattern(colBuf, r)) penalty += 40;
    }
  }

  // N4: dark module ratio balance
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) darkCount++;
    }
  }
  const total = size * size;
  const k = Math.floor(Math.abs(darkCount * 20 - total * 10) / total);
  penalty += k * 10;

  return penalty;
}

function applyBestMask(
  baseModules: boolean[][],
  isFunction: boolean[][]
): boolean[][] {
  const size = baseModules.length;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestModules: boolean[][] = baseModules;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseModules.map((row, r) =>
      row.map((val, c) =>
        isFunction[r][c] ? val : maskCondition(mask, r, c) ? !val : val
      )
    );
    drawFormatInfo(candidate, mask);
    const penalty = evaluatePenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestModules = candidate;
    }
  }

  return bestModules;
}

function buildCompactSvgPath(modules: boolean[][]): string {
  const size = modules.length;
  const parts: string[] = [];

  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (!modules[r][c]) {
        c++;
        continue;
      }
      const start = c;
      while (c < size && modules[r][c]) {
        c++;
      }
      const run = c - start;
      parts.push(`M${start} ${r}h${run}v1h-${run}z`);
    }
  }

  return parts.join("");
}

/**
 * Generates a QR Code matrix and compact SVG path for the given text/URL.
 */
export function generateQrCode(text: string): QrMatrixResult {
  const bytes = encodeUtf8(text);
  const spec = selectVersionSpec(bytes.length);
  const dataCodewords = buildDataCodewords(bytes, spec);
  const finalCodewords = buildFinalCodewords(dataCodewords, spec);

  const { modules, isFunction } = createFunctionMatrix(spec);
  placeDataBits(modules, isFunction, finalCodewords);
  const masked = applyBestMask(modules, isFunction);
  const svgPath = buildCompactSvgPath(masked);

  return {
    modules: masked,
    size: spec.size,
    version: spec.version,
    svgPath,
  };
}
