import * as fs from "node:fs";
import * as path from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

type RGB = [number, number, number];
const C = {
  wallTop: [16, 30, 70] as RGB,
  wallBot: [30, 62, 100] as RGB,
  floor: [50, 42, 76] as RGB,
  floorLine: [72, 62, 104] as RGB,
  shelf: [22, 40, 68] as RGB,
  shelfEdge: [255, 196, 86] as RGB,
  fridge: [145, 232, 242] as RGB,
  fridgeFrame: [222, 248, 255] as RGB,
  fridgeDark: [44, 118, 150] as RGB,
  window: [9, 17, 50] as RGB,
  moon: [255, 236, 160] as RGB,
  star: [255, 255, 220] as RGB,
  lamp: [255, 192, 72] as RGB,
  lampShade: [232, 92, 70] as RGB,
  cat: [246, 147, 46] as RGB,
  catLight: [255, 208, 134] as RGB,
  catDark: [188, 94, 24] as RGB,
  cream: [255, 241, 212] as RGB,
  pink: [246, 132, 147] as RGB,
  ink: [34, 27, 44] as RGB,
  apron: [18, 162, 156] as RGB,
  apronDark: [11, 114, 118] as RGB,
  cap: [232, 72, 82] as RGB,
  counter: [152, 86, 50] as RGB,
  counterTop: [212, 140, 84] as RGB,
  counterDark: [104, 57, 34] as RGB,
  register: [72, 82, 108] as RGB,
  registerDark: [44, 51, 74] as RGB,
  screen: [124, 255, 172] as RGB,
  mouse: [168, 173, 192] as RGB,
  mouseDark: [114, 119, 144] as RGB,
  fish: [255, 172, 92] as RGB,
  white: [255, 255, 255] as RGB,
  shadow: [10, 12, 34] as RGB,
  glow: [255, 220, 140] as RGB,
};

function set(x: number, y: number, c: RGB): void {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
function blend(x: number, y: number, c: RGB, a: number): void {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = Math.round(px[i] * (1 - a) + c[0] * a);
  px[i + 1] = Math.round(px[i + 1] * (1 - a) + c[1] * a);
  px[i + 2] = Math.round(px[i + 2] * (1 - a) + c[2] * a);
}
function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let j = Math.max(0, y); j < Math.min(H, y + h); j++)
    for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) set(i, j, c);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) set(x, y, c);
    }
}
function blendEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a: number): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      const d = dx * dx + dy * dy;
      if (d <= 1) blend(x, y, c, a * (1 - d * 0.55)); // soft falloff
    }
}
function circle(cx: number, cy: number, r: number, c: RGB): void { ellipse(cx, cy, r, r, c); }
function roundedRect(x: number, y: number, w: number, h: number, r: number, c: RGB): void {
  fillRect(x + r, y, w - 2 * r, h, c);
  fillRect(x, y + r, w, h - 2 * r, c);
  circle(x + r, y + r, r, c); circle(x + w - r, y + r, r, c);
  circle(x + r, y + h - r, r, c); circle(x + w - r, y + h - r, r, c);
}
function triangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: RGB): void {
  const minX = Math.floor(Math.min(x1, x2, x3)), maxX = Math.ceil(Math.max(x1, x2, x3));
  const minY = Math.floor(Math.min(y1, y2, y3)), maxY = Math.ceil(Math.max(y1, y2, y3));
  const d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const a = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / d;
    const b = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / d;
    if (a >= 0 && b >= 0 && a + b <= 1) set(x, y, c);
  }
}
function polygon(pts: [number, number][], c: RGB, alpha = 1): void {
  const minX = Math.floor(Math.min(...pts.map(p => p[0]))), maxX = Math.ceil(Math.max(...pts.map(p => p[0])));
  const minY = Math.floor(Math.min(...pts.map(p => p[1]))), maxY = Math.ceil(Math.max(...pts.map(p => p[1])));
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) { if (alpha >= 1) set(x, y, c); else blend(x, y, c, alpha); }
  }
}
function line(x1: number, y1: number, x2: number, y2: number, w: number, c: RGB): void {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
  for (let i = 0; i <= steps; i++) circle(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps, w / 2, c);
}
function arc(cx: number, cy: number, r: number, a0: number, a1: number, w: number, c: RGB): void {
  for (let a = a0; a <= a1; a += 0.02) circle(cx + Math.cos(a) * r, cy + Math.sin(a) * r, w / 2, c);
}
function dashedLine(x1: number, y1: number, x2: number, y2: number, w: number, c: RGB): void {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
  for (let i = 0; i <= steps; i += 16) circle(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps, w / 2, c);
}

// ---------- background wall + floor ----------
for (let y = 0; y < 800; y++) {
  const t = y / 800;
  const c: RGB = [
    Math.round(C.wallTop[0] + (C.wallBot[0] - C.wallTop[0]) * t),
    Math.round(C.wallTop[1] + (C.wallBot[1] - C.wallTop[1]) * t),
    Math.round(C.wallTop[2] + (C.wallBot[2] - C.wallTop[2]) * t),
  ];
  fillRect(0, y, W, 1, c);
}
// subtle wall panel seams
for (let i = 1; i < 6; i++) fillRect(i * 172, 0, 3, 800, [24, 46, 86]);
fillRect(0, 800, W, 224, C.floor);
for (let i = 0; i < 9; i++) line(i * 140 - 80, 1024, i * 110 + 40, 800, 5, C.floorLine);
line(0, 880, W, 880, 5, C.floorLine);
line(0, 955, W, 955, 5, C.floorLine);
// fridge light pooling on the floor
blendEllipse(860, 905, 230, 95, C.fridge, 0.20);
blendEllipse(860, 880, 150, 60, C.fridge, 0.16);

// ---------- night window (top left) ----------
roundedRect(48, 52, 300, 300, 26, C.fridgeFrame);
roundedRect(68, 72, 260, 260, 18, C.window);
blendEllipse(250, 150, 95, 95, C.moon, 0.20); // moon halo
circle(258, 150, 52, C.moon);
circle(244, 140, 10, [240, 214, 130]); // moon craters
circle(272, 172, 8, [240, 214, 130]);
circle(238, 138, 46, C.window); // crescent bite
for (const [sx, sy, sr] of [[110, 115, 7], [160, 200, 6], [105, 265, 7], [285, 255, 6], [205, 95, 5], [140, 300, 5]] as const) {
  circle(sx, sy, sr, C.star);
  line(sx - sr * 2, sy, sx + sr * 2, sy, 4, C.star);
  line(sx, sy - sr * 2, sx, sy + sr * 2, 4, C.star);
}
fillRect(190, 72, 14, 260, C.fridgeFrame);
fillRect(68, 192, 260, 14, C.fridgeFrame);
polygon([[68, 332], [68, 292], [130, 292], [130, 268], [190, 268], [190, 332]], [22, 34, 78]);
polygon([[204, 332], [204, 300], [268, 300], [268, 278], [328, 278], [328, 332]], [22, 34, 78]);
for (const [wx, wy] of [[92, 306], [152, 284], [232, 314], [292, 294]] as const)
  fillRect(wx, wy, 13, 13, C.lamp); // tiny lit windows across the street
polygon([[84, 332], [190, 92], [232, 92], [150, 332]], C.white, 0.07); // glass sheen

// ---------- wall clock (hands only, no numerals) ----------
blendEllipse(438, 140, 72, 72, C.shadow, 0.35);
circle(432, 132, 60, C.cream);
circle(432, 132, 60, C.cream);
arc(432, 132, 57, 0, Math.PI * 2, 9, C.cap);
for (let i = 0; i < 12; i++) {
  const a = i * Math.PI / 6;
  circle(432 + Math.cos(a) * 44, 132 + Math.sin(a) * 44, i % 3 === 0 ? 5 : 3, C.ink);
}
line(432, 132, 432, 96, 9, C.ink);   // minute hand near the top
line(432, 132, 458, 148, 11, C.ink); // hour hand late at night
circle(432, 132, 8, C.cap);

// ---------- shelves with product blocks (left-center) ----------
const products: RGB[] = [
  [240, 80, 80], [255, 180, 60], [90, 200, 110], [80, 160, 255],
  [200, 110, 240], [255, 120, 170], [255, 220, 80], [70, 210, 200],
];
function shelf(x: number, y: number, w: number, seed: number): void {
  for (let i = 0; i < 6; i++) {
    const bw = 44, bx = x + 12 + i * (bw + 14), bh = 62 + ((seed + i * 17) % 3) * 14;
    const col = products[(seed + i) % products.length];
    roundedRect(bx, y - bh, bw, bh, 8, col);
    fillRect(bx + bw - 11, y - bh + 6, 7, bh - 12, [0, 0, 0]); // side shade base
    polygon([[bx + bw - 11, y - bh + 6], [bx + bw - 4, y - bh + 6], [bx + bw - 4, y - 6], [bx + bw - 11, y - 6]], col, 0.55);
    fillRect(bx + 6, y - bh + 8, 6, bh - 18, C.white); // gloss stripe
    polygon([[bx + 6, y - bh + 8], [bx + 12, y - bh + 8], [bx + 12, y - 10], [bx + 6, y - 10]], col, 0.45);
    fillRect(bx + 8, y - bh + 14, bw - 16, 16, C.cream); // blank label band, no text
    circle(bx + bw / 2, y - bh + 50, 9, C.white);
  }
  fillRect(x, y, w, 16, C.shelfEdge);
  fillRect(x, y + 16, w, 8, C.shelf);
  blendEllipse(x + w / 2, y + 34, w / 2, 16, C.shadow, 0.30); // shadow under shelf
}
blendEllipse(235, 700, 215, 320, C.shadow, 0.30);
fillRect(40, 392, 380, 300, C.shelf);
fillRect(40, 392, 380, 10, [36, 60, 98]);
shelf(52, 492, 356, 0);
shelf(52, 596, 356, 3);
shelf(52, 688, 356, 5);

// ---------- glowing fridge (right) ----------
blendEllipse(862, 420, 175, 330, C.fridge, 0.16); // halo on wall
roundedRect(742, 120, 238, 570, 24, C.fridgeFrame);
roundedRect(762, 142, 92, 526, 14, C.fridge);
roundedRect(868, 142, 92, 526, 14, C.fridge);
for (const fx of [762, 868]) {
  for (let r = 0; r < 4; r++) {
    const fy = 250 + r * 118;
    fillRect(fx + 6, fy, 80, 8, C.fridgeFrame);
    for (let b = 0; b < 3; b++) {
      const bx = fx + 14 + b * 26;
      roundedRect(bx, fy - 62, 18, 62, 6, products[(r * 3 + b + (fx > 800 ? 2 : 0)) % products.length]);
      fillRect(bx + 3, fy - 56, 4, 44, C.white); // bottle gloss
      fillRect(bx + 5, fy - 74, 8, 14, C.fridgeDark);
    }
  }
}
fillRect(848, 330, 10, 130, C.fridgeDark);
fillRect(864, 330, 10, 130, C.fridgeDark);
polygon([[778, 668], [858, 142], [892, 142], [818, 668]], C.white, 0.16); // glass shine
polygon([[884, 668], [952, 180], [974, 180], [912, 668]], C.white, 0.12);
polygon([[742, 690], [980, 690], [1024, 820], [690, 820]], C.fridge, 0.13);

// ---------- hanging lamp ----------
blendEllipse(560, 210, 190, 120, C.glow, 0.22);
line(560, 0, 560, 92, 10, C.ink);
polygon([[470, 190], [650, 190], [600, 92], [520, 92]], C.lampShade);
polygon([[560, 92], [600, 92], [650, 190], [560, 190]], [196, 66, 54]); // shade shading
ellipse(560, 192, 92, 20, C.lamp);
circle(560, 205, 30, [255, 228, 155]);
circle(550, 196, 11, C.white);
polygon([[478, 200], [642, 200], [840, 770], [290, 770]], C.glow, 0.12);
polygon([[512, 200], [608, 200], [730, 770], [400, 770]], C.glow, 0.08);

// ---------- the cat (big, centre) ----------
blendEllipse(520, 760, 250, 60, C.shadow, 0.35); // grounding shadow
// tail curling up on the left
arc(300, 640, 95, Math.PI * 0.9, Math.PI * 1.95, 44, C.cat);
arc(300, 640, 95, Math.PI * 1.55, Math.PI * 1.75, 46, C.catDark);
arc(300, 640, 95, Math.PI * 1.15, Math.PI * 1.3, 46, C.catDark);
arc(300, 640, 82, Math.PI * 1.35, Math.PI * 1.9, 10, C.catLight); // tail rim light
// body
ellipse(520, 700, 215, 235, C.cat);
blendEllipse(650, 700, 110, 220, C.catDark, 0.35); // body side shade
blendEllipse(420, 640, 90, 170, C.catLight, 0.30); // body highlight
// apron
polygon([[420, 560], [620, 560], [665, 900], [375, 900]], C.apron);
polygon([[560, 560], [620, 560], [665, 900], [590, 900]], C.apronDark); // apron shade fold
polygon([[420, 560], [620, 560], [632, 650], [408, 650]], C.apronDark);
roundedRect(468, 730, 104, 84, 14, C.apronDark); // pocket
dashedLine(480, 742, 560, 742, 6, C.cream); // pocket stitching
dashedLine(480, 802, 560, 802, 6, C.cream);
line(420, 560, 455, 470, 20, C.apron);
line(620, 560, 585, 470, 20, C.apron);
circle(520, 612, 17, C.cream); // apron badge dot
circle(520, 612, 9, C.cap);
// head
triangle(378, 330, 410, 180, 500, 268, C.cat);
triangle(662, 330, 630, 180, 540, 268, C.cat);
triangle(402, 308, 420, 222, 472, 272, C.pink);
triangle(638, 308, 620, 222, 568, 272, C.pink);
triangle(630, 180, 662, 330, 612, 300, C.catDark); // ear shade
circle(520, 395, 168, C.cat);
blendEllipse(640, 420, 80, 150, C.catDark, 0.28); // cheek shade
blendEllipse(415, 360, 70, 120, C.catLight, 0.32); // face highlight
arc(520, 395, 160, -0.55 * Math.PI, 0.25 * Math.PI, 12, C.catLight); // rim light
// forehead + cheek stripes
for (const [x1, y1, x2, y2] of [[470, 248, 478, 300], [520, 238, 520, 292], [570, 248, 562, 300]] as const)
  line(x1, y1, x2, y2, 17, C.catDark);
line(372, 400, 428, 412, 15, C.catDark);
line(668, 400, 612, 412, 15, C.catDark);
line(380, 455, 432, 455, 15, C.catDark);
line(660, 455, 608, 455, 15, C.catDark);
// muzzle
ellipse(520, 478, 92, 62, C.cream);
ellipse(462, 500, 34, 20, [255, 190, 170]);
ellipse(578, 500, 34, 20, [255, 190, 170]);
// sleepy eyes (heavy lids, night shift)
ellipse(452, 400, 30, 34, C.ink);
ellipse(588, 400, 30, 34, C.ink);
circle(462, 388, 10, C.white);
circle(598, 388, 10, C.white);
polygon([[414, 362], [492, 362], [492, 392], [414, 404]], C.cat);
polygon([[548, 362], [626, 362], [626, 404], [548, 392]], C.cat);
line(416, 398, 490, 386, 9, C.catDark);
line(624, 398, 550, 386, 9, C.catDark);
// nose + mouth
triangle(500, 452, 540, 452, 520, 476, C.pink);
arc(498, 478, 24, 0.15 * Math.PI, 0.95 * Math.PI, 8, C.ink);
arc(542, 478, 24, 0.05 * Math.PI, 0.85 * Math.PI, 8, C.ink);
// whiskers
for (const s of [-1, 1]) {
  line(520 + s * 70, 462, 520 + s * 185, 440, 7, C.cream);
  line(520 + s * 74, 484, 520 + s * 190, 492, 7, C.cream);
  line(520 + s * 68, 504, 520 + s * 172, 540, 7, C.cream);
}
// clerk cap
polygon([[408, 300], [632, 300], [600, 218], [440, 218]], C.cap);
polygon([[540, 218], [600, 218], [632, 300], [545, 300]], [196, 52, 64]); // cap shade
ellipse(520, 300, 118, 24, [190, 45, 60]);
ellipse(520, 322, 150, 22, C.cap); // brim
ellipse(470, 316, 70, 10, [255, 130, 135]); // brim highlight
circle(520, 258, 20, C.cream); // cap badge dot (no letter)
circle(520, 258, 10, C.lamp);

// ---------- checkout counter ----------
fillRect(0, 762, W, 262, C.counter);
fillRect(0, 738, W, 40, C.counterTop);
fillRect(0, 738, W, 8, [232, 168, 108]); // countertop edge light
for (let i = 0; i < 7; i++) line(40 + i * 150, 762, 190 + i * 150, 758, 4, [188, 118, 70]); // wood grain
fillRect(0, 778, W, 10, C.counterDark);
for (let i = 0; i < 6; i++) {
  fillRect(60 + i * 165, 812, 120, 170, C.counterDark);
  fillRect(72 + i * 165, 824, 96, 146, C.counter);
  fillRect(72 + i * 165, 824, 96, 7, [190, 118, 70]); // panel bevel light
}
blendEllipse(520, 790, 520, 26, C.shadow, 0.22); // shadow line under countertop

// ---------- cash register (right, paw on top) ----------
blendEllipse(805, 758, 140, 24, C.shadow, 0.35);
roundedRect(690, 560, 230, 190, 20, C.register);
polygon([[860, 560], [920, 560], [920, 750], [860, 750]], C.registerDark); // side shade
roundedRect(714, 470, 182, 112, 16, C.registerDark);
roundedRect(732, 488, 146, 62, 10, C.screen);
blendEllipse(805, 519, 85, 38, C.screen, 0.45); // screen glow
circle(768, 519, 13, [30, 140, 80]); // screen dots only, no digits
circle(805, 519, 13, [30, 140, 80]);
circle(842, 519, 13, [30, 140, 80]);
polygon([[742, 550], [800, 488], [828, 488], [772, 550]], C.white, 0.20); // screen shine
for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) {
  roundedRect(716 + k * 40, 596 + r * 38, 30, 26, 7, C.registerDark); // key shadow
  roundedRect(716 + k * 40, 592 + r * 38, 30, 26, 7, r === 2 && k === 4 ? C.lamp : C.cream);
}
fillRect(690, 716, 230, 14, C.registerDark);
roundedRect(770, 700, 70, 12, 6, C.ink); // drawer slot
// blank receipt curling out of the top
polygon([[852, 478], [892, 478], [898, 402], [886, 372], [862, 388], [856, 430]], C.white);
polygon([[878, 478], [892, 478], [898, 402], [886, 372], [878, 392]], [214, 220, 235]);
arc(874, 384, 15, Math.PI, Math.PI * 2, 8, C.white);
// coins beside the register
for (const [cx, cy] of [[662, 748], [640, 758], [676, 764]] as const) {
  circle(cx, cy, 15, C.lamp);
  circle(cx, cy, 10, [255, 214, 110]);
  circle(cx - 4, cy - 4, 4, C.white);
}

// cat arm reaching to register, paw resting on it
line(640, 640, 742, 585, 74, C.cat);
line(668, 612, 700, 640, 16, C.catDark);
ellipse(758, 578, 52, 40, C.cat);
blendEllipse(758, 600, 48, 22, C.catDark, 0.30);
line(736, 552, 732, 588, 8, C.catDark);
line(762, 548, 762, 586, 8, C.catDark);
line(788, 554, 794, 588, 8, C.catDark);
// other paw on counter
line(405, 660, 330, 745, 74, C.cat);
blendEllipse(322, 764, 62, 16, C.shadow, 0.30);
ellipse(322, 752, 54, 34, C.cat);
line(300, 732, 296, 762, 8, C.catDark);
line(328, 730, 328, 762, 8, C.catDark);

// ---------- coffee cup keeping the cat awake ----------
blendEllipse(442, 772, 46, 12, C.shadow, 0.30);
polygon([[408, 700], [476, 700], [466, 770], [418, 770]], C.white);
polygon([[452, 700], [476, 700], [466, 770], [448, 770]], [216, 222, 238]);
fillRect(404, 688, 76, 18, C.cap); // lid
fillRect(414, 726, 56, 26, C.apron); // sleeve band
arc(442, 668, 16, Math.PI * 0.15, Math.PI * 1.1, 8, [210, 225, 245]); // steam curls
arc(466, 652, 13, Math.PI * 0.15, Math.PI * 1.1, 7, [210, 225, 245]);

// ---------- fish-shaped snack on the counter ----------
blendEllipse(566, 776, 86, 16, C.shadow, 0.30);
ellipse(556, 742, 74, 34, C.fish);
triangle(618, 742, 676, 700, 676, 784, C.fish);
blendEllipse(556, 762, 66, 20, C.catDark, 0.28);
ellipse(530, 726, 40, 13, [255, 205, 140]); // top highlight
circle(514, 734, 9, C.ink);
circle(517, 731, 3, C.white);
arc(576, 742, 26, -0.6 * Math.PI, 0.6 * Math.PI, 7, C.catDark);
line(541, 716, 541, 768, 7, C.catDark);

// ---------- sleeping mouse customer (left on counter) ----------
blendEllipse(156, 782, 96, 18, C.shadow, 0.32);
ellipse(150, 748, 78, 40, C.mouse);
circle(218, 726, 36, C.mouse);
circle(200, 694, 20, C.mouse);
circle(200, 694, 11, C.pink);
ellipse(248, 738, 20, 13, C.mouseDark); // snout
circle(266, 734, 7, C.pink); // nose
arc(224, 722, 13, 0.1 * Math.PI, 0.9 * Math.PI, 6, C.ink); // closed eye
arc(84, 752, 42, Math.PI * 0.7, Math.PI * 1.7, 9, C.pink); // curled tail
// striped blanket over the mouse
polygon([[84, 724], [196, 716], [204, 772], [78, 780]], [96, 140, 220]);
polygon([[84, 742], [200, 734], [202, 750], [80, 758]], [255, 205, 90]);
polygon([[80, 764], [203, 756], [204, 772], [78, 780]], [240, 110, 130]);
ellipse(120, 716, 14, 9, C.mouse); // tiny paw peeking out

// ---------- vignette ----------
for (const [vx, vy] of [[0, 0], [W, 0], [0, H], [W, H]] as const)
  blendEllipse(vx, vy, 360, 360, C.shadow, 0.20);

// ---------- PNG encode ----------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0;
  Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "entry.png"), png);
console.log(`entry.png ${W}x${H} ${png.length} bytes -> ${outDir}`);
