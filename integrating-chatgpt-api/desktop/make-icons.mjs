// Draws the luoai robot logo and writes the app icons (PNG, ICO, ICNS).
// Run from the project root:  node desktop/make-icons.mjs
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

/* ----------------------------- PNG encoder ----------------------------- */

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(w, h, rgba) {
  const stride = w * 4 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * stride + 1, y * w * 4, (y + 1) * w * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/* ------------------------------- shapes -------------------------------- */

const inRoundRect = (x, y, x0, y0, w, h, r) => {
  if (x < x0 || x > x0 + w || y < y0 || y > y0 + h) return false;
  const cx = Math.min(Math.max(x, x0 + r), x0 + w - r);
  const cy = Math.min(Math.max(y, y0 + r), y0 + h - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};
const inCircle = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

const isWhite = (x, y) =>
  (inRoundRect(x, y, 165, 205, 168, 108, 30) && !inRoundRect(x, y, 178, 218, 142, 82, 17)) || // head outline
  (x >= 244 && x <= 254 && y >= 176 && y <= 206) || // antenna stem
  inRoundRect(x, y, 232, 160, 34, 18, 9) || // antenna cap
  inCircle(x, y, 224, 259, 8.5) ||
  inCircle(x, y, 277, 259, 8.5);

function render(size, rounded) {
  const rgba = Buffer.alloc(size * size * 4);
  const ss = size >= 512 ? 3 : 4;
  const scale = 500 / size;
  const total = ss * ss;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let white = 0;
      let opaque = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const x = (px + (sx + 0.5) / ss) * scale;
          const y = (py + (sy + 0.5) / ss) * scale;
          if (rounded && !inRoundRect(x, y, 0, 0, 500, 500, 112)) continue;
          opaque++;
          if (isWhite(x, y)) white++;
        }
      }
      const i = (py * size + px) * 4;
      const v = Math.round((255 * white) / total);
      rgba[i] = v;
      rgba[i + 1] = v;
      rgba[i + 2] = v;
      rgba[i + 3] = Math.round((255 * opaque) / total);
    }
  }
  return encodePng(size, size, rgba);
}

/* ----------------------------- containers ------------------------------ */

function encodeIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const dir = Buffer.alloc(16 * images.length);
  let offset = 6 + dir.length;
  images.forEach((img, i) => {
    const o = i * 16;
    dir[o] = img.size >= 256 ? 0 : img.size;
    dir[o + 1] = img.size >= 256 ? 0 : img.size;
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(img.png.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += img.png.length;
  });
  return Buffer.concat([header, dir, ...images.map((i) => i.png)]);
}

function encodeIcns(entries) {
  const parts = entries.map((e) => {
    const h = Buffer.alloc(8);
    h.write(e.type, 0, 4, "ascii");
    h.writeUInt32BE(e.png.length + 8, 4);
    return Buffer.concat([h, e.png]);
  });
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.write("icns", 0, 4, "ascii");
  head.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([head, body]);
}

/* -------------------------------- output ------------------------------- */

const full = (size) => render(size, false);
const rounded = (size) => render(size, true);

writeFileSync("public/icons/icon-512.png", full(512));
writeFileSync("public/icons/icon-192.png", full(192));
writeFileSync("public/icons/apple-touch-icon.png", full(180));
writeFileSync("src/app/icon.png", full(512));
writeFileSync("desktop/icon.png", rounded(1024));

writeFileSync("desktop/icon.ico", encodeIco([16, 32, 64, 256].map((size) => ({ size, png: rounded(size) }))));
writeFileSync(
  "desktop/icon.icns",
  encodeIcns([
    { type: "ic11", png: rounded(64) },
    { type: "ic12", png: rounded(128) },
    { type: "ic08", png: rounded(256) },
    { type: "ic09", png: rounded(512) },
    { type: "ic10", png: rounded(1024) },
  ])
);

console.log("Wrote public/icons/*.png, src/app/icon.png, desktop/icon.png, desktop/icon.ico, desktop/icon.icns");
