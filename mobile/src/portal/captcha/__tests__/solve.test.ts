import { PNG } from "pngjs";
import { CAPTCHA_MODEL_BASE64 } from "../model";
import { solveCaptcha } from "../solve";

const raw = Buffer.from(CAPTCHA_MODEL_BASE64, "base64");
const numChars = raw[0];
const tW = raw[1];
const tH = raw[2];
const chars = Array.from(raw.subarray(4, 4 + numChars), (c) => String.fromCharCode(c));
const templatesOffset = 4 + numChars * 5;

function encodeGray(width: number, height: number, gray: Uint8Array): Uint8Array {
  const png = new PNG({ width, height });
  for (let i = 0; i < gray.length; i++) {
    png.data[i * 4] = gray[i];
    png.data[i * 4 + 1] = gray[i];
    png.data[i * 4 + 2] = gray[i];
    png.data[i * 4 + 3] = 255;
  }
  return new Uint8Array(PNG.sync.write(png));
}

function renderCaptcha(text: string): Uint8Array {
  const width = 220;
  const height = 30;
  const gray = new Uint8Array(width * height).fill(255);
  let x = 6;
  for (const ch of text) {
    const c = chars.indexOf(ch);
    const w = 12 + (c % 5);
    const h = 18 + (c % 6);
    const y0 = 3 + (c % 5);
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const tx = Math.min(tW - 1, Math.floor((xx / w) * tW));
        const ty = Math.min(tH - 1, Math.floor((yy / h) * tH));
        gray[(y0 + yy) * width + x + xx] = 255 - raw[templatesOffset + c * tW * tH + ty * tW + tx];
      }
    }
    x += w + 6;
  }
  return encodeGray(width, height, gray);
}

describe("solveCaptcha", () => {
  it("reads every character in the model", async () => {
    for (let i = 0; i < chars.length; i += 6) {
      const text = chars.slice(i, i + 6).join("");
      await expect(solveCaptcha(renderCaptcha(text))).resolves.toBe(text);
    }
  });

  it("returns null for an image of the wrong size", async () => {
    const png = encodeGray(10, 10, new Uint8Array(100));
    await expect(solveCaptcha(png)).resolves.toBeNull();
  });
});