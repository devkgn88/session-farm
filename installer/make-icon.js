// 픽셀 새싹 아이콘(public/farm.ico) 생성 — 32x32 도트를 16/32/48/64/256으로 확대해 ICO(BMP)로 저장
// 실행: node make-icon.js
// © 2026 김가남 (Ganam Kim) · MIT License
const fs = require('fs');
const path = require('path');
const N = 32;
const col = {
  ink: [59, 58, 46], soil: [156, 118, 80], soilLt: [200, 162, 122], soilDk: [120, 88, 58],
  leaf: [139, 195, 74], leafLt: [190, 228, 130], leafDk: [94, 154, 46], stem: [94, 154, 46],
};
const g = Array.from({ length: N }, () => Array(N).fill(null));
const inEllipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  // 흙 둔덕 (아래쪽 반원)
  if (y >= 21 && inEllipse(x + 0.5, y + 0.5, 16, 29, 14.5, 9)) g[y][x] = (x * 5 + y * 3) % 9 === 0 ? col.soilDk : y < 24 ? col.soilLt : col.soil;
  // 줄기
  if (x >= 14 && x <= 17 && y >= 11 && y <= 23) g[y][x] = col.stem;
  // 왼쪽 잎 · 오른쪽 잎 (오른쪽이 조금 더 위·크게)
  if (inEllipse(x + 0.5, y + 0.5, 10, 13, 6.5, 3.8)) g[y][x] = y < 12 && x > 6 && x < 12 ? col.leafLt : col.leaf;
  if (inEllipse(x + 0.5, y + 0.5, 22, 9, 7, 4.2)) g[y][x] = y < 8 && x > 19 && x < 25 ? col.leafLt : col.leaf;
}
// 잎맥
for (let x = 6; x <= 14; x++) if (g[13][x] === col.leaf || g[13][x] === col.leafLt) g[13][x] = col.leafDk;
for (let x = 17; x <= 26; x++) if (g[9][x] === col.leaf || g[9][x] === col.leafLt) g[9][x] = col.leafDk;
// 외곽선: 빈 칸과 맞닿은 칸
const filled = g.map(r => r.map(Boolean));
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (filled[y][x]) {
  if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ox, oy]) => !filled[y + oy]?.[x + ox])) g[y][x] = col.ink;
}

function bmp(size) {
  const k = size / N, rowBytes = size * 4, mask = Math.ceil(size / 32) * 4;
  const buf = Buffer.alloc(40 + rowBytes * size + mask * size);
  buf.writeUInt32LE(40, 0); buf.writeInt32LE(size, 4); buf.writeInt32LE(size * 2, 8);
  buf.writeUInt16LE(1, 12); buf.writeUInt16LE(32, 14); buf.writeUInt32LE(rowBytes * size + mask * size, 20);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const c = g[Math.floor(y / k)][Math.floor(x / k)], o = 40 + (size - 1 - y) * rowBytes + x * 4;
    if (c) { buf[o] = c[2]; buf[o + 1] = c[1]; buf[o + 2] = c[0]; buf[o + 3] = 255; }
  }
  return buf;
}
const sizes = [16, 32, 48, 64, 256], imgs = sizes.map(bmp);
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let off = head.length;
sizes.forEach((s, i) => {
  const e = 6 + i * 16;
  head[e] = s === 256 ? 0 : s; head[e + 1] = s === 256 ? 0 : s;
  head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(imgs[i].length, e + 8); head.writeUInt32LE(off, e + 12);
  off += imgs[i].length;
});
fs.writeFileSync(path.join(__dirname, '..', 'public', 'farm.ico'), Buffer.concat([head, ...imgs]));
console.log('farm.ico written');
