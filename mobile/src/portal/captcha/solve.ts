import { inflate } from "pako";
import { CAPTCHA_MODEL_BASE64 } from "./model";

const WIDTH = 220;
const HEIGHT = 30;
const INK_THRESHOLD = 128;

interface LoadedTemplates {
  numChars: number;
  tW: number;
  tH: number;
  dim: number;
  chars: string[];
  normTemplates: Float32Array;
}

let cachedTemplates: LoadedTemplates | undefined;

function getTemplates(): LoadedTemplates {
  if (cachedTemplates) {
    return cachedTemplates;
  }

  const raw = Uint8Array.from(atob(CAPTCHA_MODEL_BASE64), (char) => char.charCodeAt(0));
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);

  const numChars = raw[0];
  const tW = raw[1];
  const tH = raw[2];
  const dim = tW * tH;

  let offset = 4;
  const chars: string[] = [];
  for (let i = 0; i < numChars; i++) {
    chars.push(String.fromCharCode(raw[offset + i]));
  }
  offset += numChars;

  const norms = new Float32Array(numChars);
  for (let i = 0; i < numChars; i++) {
    norms[i] = view.getFloat32(offset + i * 4, true);
  }
  offset += numChars * 4;

  const normTemplates = new Float32Array(numChars * dim);
  for (let c = 0; c < numChars; c++) {
    const invNorm = norms[c] > 0 ? 1.0 / norms[c] : 1.0;
    const base = c * dim;
    for (let p = 0; p < dim; p++) {
      normTemplates[base + p] = raw[offset + base + p] * invNorm;
    }
  }

  cachedTemplates = { numChars, tW, tH, dim, chars, normTemplates };
  return cachedTemplates;
}

interface DecodedPng {
  width: number;
  height: number;
  depth: number;
  channels: number;
  palette: Uint8Array | null;
  rowBytes: number;
  data: Uint8Array;
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CHANNELS_BY_COLOR_TYPE: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function decodePng(bytes: Uint8Array): DecodedPng {
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) {
      throw new Error("Invalid PNG signature");
    }
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0;
  let height = 0;
  let depth = 0;
  let colorType = -1;
  let interlace = 0;
  let palette: Uint8Array | null = null;
  const idatChunks: Uint8Array[] = [];
  let idatLength = 0;

  let offset = 8;
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    const start = offset + 8;
    if (start + length > bytes.length) {
      throw new Error("Truncated PNG chunk");
    }
    if (type === "IHDR") {
      width = view.getUint32(start);
      height = view.getUint32(start + 4);
      depth = bytes[start + 8];
      colorType = bytes[start + 9];
      interlace = bytes[start + 12];
    } else if (type === "PLTE") {
      palette = bytes.subarray(start, start + length);
    } else if (type === "IDAT") {
      idatChunks.push(bytes.subarray(start, start + length));
      idatLength += length;
    } else if (type === "IEND") {
      break;
    }
    offset = start + length + 4;
  }

  const channels = CHANNELS_BY_COLOR_TYPE[colorType];
  if (!channels || width === 0 || height === 0) {
    throw new Error("Unsupported or missing PNG header");
  }
  if (interlace !== 0) {
    throw new Error("Interlaced PNG is not supported");
  }
  if (colorType === 3 && !palette) {
    throw new Error("Missing PNG palette");
  }

  const compressed = new Uint8Array(idatLength);
  let position = 0;
  for (const chunk of idatChunks) {
    compressed.set(chunk, position);
    position += chunk.length;
  }
  const inflated = inflate(compressed);

  const bitsPerPixel = channels * depth;
  const bytesPerPixel = Math.max(1, bitsPerPixel >> 3);
  const rowBytes = Math.ceil((width * bitsPerPixel) / 8);
  if (inflated.length < height * (rowBytes + 1)) {
    throw new Error("PNG image data is too short");
  }

  const data = new Uint8Array(height * rowBytes);
  for (let y = 0; y < height; y++) {
    const filter = inflated[y * (rowBytes + 1)];
    const source = y * (rowBytes + 1) + 1;
    const destination = y * rowBytes;
    const previous = destination - rowBytes;
    for (let i = 0; i < rowBytes; i++) {
      const raw = inflated[source + i];
      const a = i >= bytesPerPixel ? data[destination + i - bytesPerPixel] : 0;
      const b = y > 0 ? data[previous + i] : 0;
      const c = y > 0 && i >= bytesPerPixel ? data[previous + i - bytesPerPixel] : 0;
      let value: number;
      switch (filter) {
        case 0:
          value = raw;
          break;
        case 1:
          value = raw + a;
          break;
        case 2:
          value = raw + b;
          break;
        case 3:
          value = raw + ((a + b) >> 1);
          break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          value = raw + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default:
          throw new Error(`Unknown PNG filter type ${filter}`);
      }
      data[destination + i] = value & 0xff;
    }
  }

  return { width, height, depth, channels, palette, rowBytes, data };
}

function pngToGray(png: DecodedPng, out: Uint8Array): void {
  const { width, height, depth, channels, data, palette, rowBytes } = png;
  const isPalette = !!palette;
  const maxSample = depth === 16 ? 65535 : (1 << depth) - 1;

  const sample = (y: number, i: number): number => {
    const row = y * rowBytes;
    if (depth === 8) {
      return data[row + i];
    }
    if (depth === 16) {
      return (data[row + i * 2] << 8) | data[row + i * 2 + 1];
    }
    const bitOffset = i * depth;
    const byte = data[row + (bitOffset >> 3)];
    return (byte >> (8 - depth - (bitOffset & 7))) & maxSample;
  };
  const scale = (v: number): number => (depth === 8 || isPalette ? v : Math.floor((v * 255) / maxSample + 0.5));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r: number;
      let g: number;
      let b: number;
      if (isPalette) {
        const index = sample(y, x) * 3;
        r = palette![index] ?? 0;
        g = palette![index + 1] ?? 0;
        b = palette![index + 2] ?? 0;
      } else if (channels >= 3) {
        const i = x * channels;
        r = scale(sample(y, i));
        g = scale(sample(y, i + 1));
        b = scale(sample(y, i + 2));
      } else {
        r = g = b = scale(sample(y, x * channels));
      }
      out[y * width + x] = (0.299 * r + 0.587 * g + 0.114 * b) | 0;
    }
  }
}

const grayBuffer = new Uint8Array(WIDTH * HEIGHT);
const columnInk = new Uint8Array(WIDTH);

export async function solveCaptcha(image: ArrayBuffer | Uint8Array): Promise<string | null> {
  try {
    const { numChars, tW, tH, dim, chars, normTemplates } = getTemplates();
    const cropBuffer = new Float32Array(dim);
    const png = decodePng(image instanceof Uint8Array ? image : new Uint8Array(image));
    if (png.width !== WIDTH || png.height !== HEIGHT) {
      throw new Error(`Expected ${WIDTH}x${HEIGHT} PNG, got ${png.width}x${png.height}`);
    }

    pngToGray(png, grayBuffer);
    columnInk.fill(0);
    for (let y = 0; y < HEIGHT; y++) {
      const rowOffset = y * WIDTH;
      for (let x = 0; x < WIDTH; x++) {
        if (grayBuffer[rowOffset + x] < INK_THRESHOLD) {
          columnInk[x] = 1;
        }
      }
    }

    let result = "";
    let x = 0;
    while (x < WIDTH) {
      if (columnInk[x] === 0) {
        x++;
        continue;
      }
      const x0 = x;
      while (x < WIDTH && columnInk[x] === 1) x++;
      const x1 = x;
      const cropW = x1 - x0;

      let y0 = HEIGHT;
      let y1 = -1;
      for (let y = 0; y < HEIGHT; y++) {
        const rowOffset = y * WIDTH;
        for (let cropX = x0; cropX < x1; cropX++) {
          if (grayBuffer[rowOffset + cropX] < INK_THRESHOLD) {
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
            break;
          }
        }
      }
      if (y1 < y0) continue;
      const cropH = y1 - y0 + 1;

      const scaleX = cropW / tW;
      const scaleY = cropH / tH;
      for (let ty = 0; ty < tH; ty++) {
        const sy = (ty + 0.5) * scaleY - 0.5;
        const sy0 = sy < 0 ? 0 : sy >= cropH - 1 ? cropH - 1 : sy | 0;
        const sy1 = sy0 + 1 < cropH ? sy0 + 1 : sy0;
        const wy = sy < 0 ? 0 : sy >= cropH - 1 ? 0 : sy - sy0;
        const row0 = (y0 + sy0) * WIDTH + x0;
        const row1 = (y0 + sy1) * WIDTH + x0;
        const destinationRow = ty * tW;

        for (let tx = 0; tx < tW; tx++) {
          const sx = (tx + 0.5) * scaleX - 0.5;
          const sx0 = sx < 0 ? 0 : sx >= cropW - 1 ? cropW - 1 : sx | 0;
          const sx1 = sx0 + 1 < cropW ? sx0 + 1 : sx0;
          const wx = sx < 0 ? 0 : sx >= cropW - 1 ? 0 : sx - sx0;

          const p00 = grayBuffer[row0 + sx0];
          const p01 = grayBuffer[row0 + sx1];
          const p10 = grayBuffer[row1 + sx0];
          const p11 = grayBuffer[row1 + sx1];

          const top = p00 + (p01 - p00) * wx;
          const bottom = p10 + (p11 - p10) * wx;
          const value = top + (bottom - top) * wy;
          cropBuffer[destinationRow + tx] = 1.0 - value * (1.0 / 255.0);
        }
      }

      let bestChar = chars[0];
      let bestScore = -Infinity;
      for (let c = 0; c < numChars; c++) {
        const base = c * dim;
        let dot = 0;
        for (let p = 0; p < dim; p++) {
          dot += cropBuffer[p] * normTemplates[base + p];
        }
        if (dot > bestScore) {
          bestScore = dot;
          bestChar = chars[c];
        }
      }
      result += bestChar;
    }

    return result || null;
  } catch {
    return null;
  }
}