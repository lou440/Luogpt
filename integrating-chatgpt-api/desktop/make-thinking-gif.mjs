// Renders the frames of the "thinking" robot animation (PNG frames).
// Assemble them into a GIF with ImageMagick:
//   node desktop/make-thinking-gif.mjs && convert -delay 8 -loop 0 /tmp/robot-frames/f*.png public/robot-thinking.gif
import { mkdirSync, writeFileSync } from "node:fs";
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
const inEllipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

/** One frame of the robot. dy: vertical bob, eyeDx: gaze, eyeOpen: 1 open … 0.15 closed, cap: antenna cap scale. */
function renderRobot(size, { dy = 0, eyeDx = 0, eyeOpen = 1, cap = 1 }) {
  const rgba = Buffer.alloc(size * size * 4);
  const ss = 4;
  const scale = 500 / size;
  const total = ss * ss;
  const capW = 34 * cap;
  const capH = 18 * cap;
  const isWhite = (x, y) => {
    const yy = y - dy; // the whole robot moves by dy
    return (
      (inRoundRect(x, yy, 165, 205, 168, 108, 30) && !inRoundRect(x, yy, 178, 218, 142, 82, 17)) ||
      (x >= 244 && x <= 254 && yy >= 176 && yy <= 208) ||
      inRoundRect(x, yy, 249 - capW / 2, 169 - capH / 2, capW, capH, capH / 2) ||
      inEllipse(x, yy, 224 + eyeDx, 259, 8.5, Math.max(8.5 * eyeOpen, 1.3)) ||
      inEllipse(x, yy, 277 + eyeDx, 259, 8.5, Math.max(8.5 * eyeOpen, 1.3))
    );
  };
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let white = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          if (isWhite((px + (sx + 0.5) / ss) * scale, (py + (sy + 0.5) / ss) * scale)) white++;
        }
      }
      const i = (py * size + px) * 4;
      const v = Math.round((255 * white) / total);
      rgba[i] = v;
      rgba[i + 1] = v;
      rgba[i + 2] = v;
      rgba[i + 3] = 255;
    }
  }
  return encodePng(size, size, rgba);
}

/* -------------------------------- frames ------------------------------- */

const FRAMES = 24;
const SIZE = 240;
const out = "/tmp/robot-frames";
mkdirSync(out, { recursive: true });

for (let i = 0; i < FRAMES; i++) {
  const t = i / FRAMES;
  const blink = i === 20 || i === 21 ? 0.15 : i === 22 ? 0.6 : 1;
  const png = renderRobot(SIZE, {
    dy: 5 * Math.sin(2 * Math.PI * t), // gentle bob
    eyeDx: 11 * Math.sin(4 * Math.PI * t), // looks left and right twice per loop
    eyeOpen: blink, // blinks near the end of the loop
    cap: 1 + 0.22 * Math.max(0, Math.sin(4 * Math.PI * t)), // antenna pulses
  });
  writeFileSync(`${out}/f${String(i).padStart(2, "0")}.png`, png);
}
console.log(`Wrote ${FRAMES} frames to ${out}`);
