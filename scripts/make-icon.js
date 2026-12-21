'use strict';
// Generates assets/icon.png (256x256 paw print) with no dependencies.
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const S = 256;
const SS = 4; // supersampling for smooth edges

const shapes = [
  { kind: 'circle', cx: 128, cy: 128, r: 122, color: [244, 162, 89] },
  { kind: 'circle', cx: 128, cy: 128, r: 112, color: [255, 236, 214] },
  { kind: 'ellipse', cx: 128, cy: 162, rx: 46, ry: 38, color: [217, 110, 70] },
  { kind: 'ellipse', cx: 74, cy: 112, rx: 19, ry: 23, color: [217, 110, 70] },
  { kind: 'ellipse', cx: 106, cy: 78, rx: 19, ry: 24, color: [217, 110, 70] },
  { kind: 'ellipse', cx: 150, cy: 78, rx: 19, ry: 24, color: [217, 110, 70] },
  { kind: 'ellipse', cx: 182, cy: 112, rx: 19, ry: 23, color: [217, 110, 70] },
];

function inside(sh, x, y) {
  if (sh.kind === 'circle') return (x - sh.cx) ** 2 + (y - sh.cy) ** 2 <= sh.r ** 2;
  return ((x - sh.cx) / sh.rx) ** 2 + ((y - sh.cy) / sh.ry) ** 2 <= 1;
}

const raw = Buffer.alloc((S * 4 + 1) * S);
for (let y = 0; y < S; y++) {
  raw[y * (S * 4 + 1)] = 0; // filter: none
  for (let x = 0; x < S; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const px = x + (sx + 0.5) / SS;
        const py = y + (sy + 0.5) / SS;
        let col = null;
        for (const sh of shapes) if (inside(sh, px, py)) col = sh.color;
        if (col) { r += col[0]; g += col[1]; b += col[2]; a += 1; }
      }
    }
    const o = y * (S * 4 + 1) + 1 + x * 4;
    raw[o] = a ? Math.round(r / a) : 0;
    raw[o + 1] = a ? Math.round(g / a) : 0;
    raw[o + 2] = a ? Math.round(b / a) : 0;
    raw[o + 3] = Math.round((a / (SS * SS)) * 255);
  }
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(S, 0);
ihdr.writeUInt32BE(S, 4);
ihdr[8] = 8;  // bit depth
ihdr[9] = 6;  // RGBA
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0)),
]);

const out = path.join(__dirname, '..', 'assets', 'icon.png');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, png);
console.log('Wrote', out);
