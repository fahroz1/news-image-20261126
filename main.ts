// THE WORLD — Thursday, 26 November 2026
// One-page newspaper front page, drawn entirely by code.
// Own rasterizer, own bitmap font, own PNG encoder.
// Node standard library only. No network, no external assets.
// Fully deterministic: fixed seed 20261126.

import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const W = 1024;
const H = 1024;
const SEED = 20261126;

// ---------- colours ----------
const PAPER = [250, 246, 235];
const INK = [30, 28, 25];
const RED = [178, 34, 34];
const DARKRED = [140, 30, 30];
const BLUE = [38, 84, 140];
const SKY = [168, 205, 230];
const PALESKY = [205, 226, 240];
const SEA = [44, 110, 150];
const DEEPSEA = [28, 78, 118];
const GOLD = [201, 162, 39];
const GREY = [120, 118, 112];
const LIGHTGREY = [210, 206, 198];
const GREEN = [46, 125, 72];
const ORANGE = [230, 120, 30];
const BRIGHTORANGE = [245, 140, 40];
const YELLOW = [245, 200, 60];
const WHITE = [255, 255, 255];
const BLACK = [15, 15, 15];
const BROWN = [110, 72, 40];
const PANELBG = [238, 232, 220];

// ---------- seeded PRNG (mulberry32), fixed seed ----------
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(SEED);

// ---------- canvas ----------
const buf = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) {
  buf[i * 3] = PAPER[0];
  buf[i * 3 + 1] = PAPER[1];
  buf[i * 3 + 2] = PAPER[2];
}

function setPixel(x, y, c) {
  x = Math.floor(x);
  y = Math.floor(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  buf[i] = c[0];
  buf[i + 1] = c[1];
  buf[i + 2] = c[2];
}

function fillRect(x, y, w, h, c) {
  x = Math.floor(x);
  y = Math.floor(y);
  w = Math.floor(w);
  h = Math.floor(h);
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * W + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      buf[i] = c[0];
      buf[i + 1] = c[1];
      buf[i + 2] = c[2];
      i += 3;
    }
  }
}

function hline(x, y, w, c) {
  fillRect(x, y, w, 1, c);
}

function vline(x, y, h, c) {
  fillRect(x, y, 1, h, c);
}

// Bresenham line
function line(x0, y0, x1, y1, c) {
  x0 = Math.floor(x0);
  y0 = Math.floor(y0);
  x1 = Math.floor(x1);
  y1 = Math.floor(y1);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  while (true) {
    setPixel(x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

function disc(cx, cy, r, c) {
  cx = Math.floor(cx);
  cy = Math.floor(cy);
  r = Math.floor(r);
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y));
    for (let x = -half; x <= half; x++) {
      setPixel(cx + x, cy + y, c);
    }
  }
}

function ring(cx, cy, r, c, thick) {
  for (let a = 0; a < 360; a += 2) {
    const rad = (a * Math.PI) / 180;
    for (let t = 0; t < thick; t++) {
      setPixel(cx + Math.round(Math.cos(rad) * (r - t)), cy + Math.round(Math.sin(rad) * (r - t)), c);
    }
  }
}

// Filled triangle via scanline
function tri(x0, y0, x1, y1, x2, y2, c) {
  const pts = [
    [x0, y0],
    [x1, y1],
    [x2, y2],
  ].sort((a, b) => a[1] - b[1]);
  const [ax, ay] = pts[0];
  const [bx, by] = pts[1];
  const [cx, cy] = pts[2];
  for (let y = Math.floor(ay); y <= Math.floor(cy); y++) {
    let xa;
    let xb;
    if (y < by) {
      xa = by === ay ? ax : ax + ((bx - ax) * (y - ay)) / (by - ay);
      xb = ax + ((cx - ax) * (y - ay)) / (cy - ay);
    } else {
      xa = cy === by ? bx : bx + ((cx - bx) * (y - by)) / (cy - by);
      xb = ax + ((cx - ax) * (y - ay)) / (cy - ay);
    }
    const xStart = Math.floor(Math.min(xa, xb));
    const xEnd = Math.ceil(Math.max(xa, xb));
    for (let x = xStart; x <= xEnd; x++) setPixel(x, y, c);
  }
}

// Filled polygon (even-odd scanline)
function poly(points, c) {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minY = Math.min(minY, p[1]);
    maxY = Math.max(maxY, p[1]);
  }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs = [];
    for (let i = 0; i < points.length; i++) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[(i + 1) % points.length];
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
        xs.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.floor(xs[k]); x <= Math.ceil(xs[k + 1]); x++) setPixel(x, y, c);
    }
  }
}

function rectBorder(x, y, w, h, c, t) {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}

// ---------- CRC32 ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePNG() {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter type 0
    buf.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- bitmap font: 5x7 glyphs, "1" = on ----------
// prettier-ignore
const FONT = {
  "A": ["01110","10001","10001","11111","10001","10001","10001"],
  "B": ["11110","10001","10001","11110","10001","10001","11110"],
  "C": ["01110","10001","10000","10000","10000","10001","01110"],
  "D": ["11110","10001","10001","10001","10001","10001","11110"],
  "E": ["11111","10000","10000","11110","10000","10000","11111"],
  "F": ["11111","10000","10000","11110","10000","10000","10000"],
  "G": ["01110","10001","10000","10111","10001","10001","01111"],
  "H": ["10001","10001","10001","11111","10001","10001","10001"],
  "I": ["01110","00100","00100","00100","00100","00100","01110"],
  "J": ["00111","00010","00010","00010","00010","10010","01100"],
  "K": ["10001","10010","10100","11000","10100","10010","10001"],
  "L": ["10000","10000","10000","10000","10000","10000","11111"],
  "M": ["10001","11011","10101","10101","10001","10001","10001"],
  "N": ["10001","11001","10101","10011","10001","10001","10001"],
  "O": ["01110","10001","10001","10001","10001","10001","01110"],
  "P": ["11110","10001","10001","11110","10000","10000","10000"],
  "Q": ["01110","10001","10001","10001","10101","10010","01101"],
  "R": ["11110","10001","10001","11110","10100","10010","10001"],
  "S": ["01111","10000","10000","01110","00001","00001","11110"],
  "T": ["11111","00100","00100","00100","00100","00100","00100"],
  "U": ["10001","10001","10001","10001","10001","10001","01110"],
  "V": ["10001","10001","10001","10001","10001","01010","00100"],
  "W": ["10001","10001","10001","10101","10101","10101","01010"],
  "X": ["10001","10001","01010","00100","01010","10001","10001"],
  "Y": ["10001","10001","01010","00100","00100","00100","00100"],
  "Z": ["11111","00001","00010","00100","01000","10000","11111"],
  "a": ["00000","00000","01110","00001","01111","10001","01111"],
  "b": ["10000","10000","11110","10001","10001","10001","11110"],
  "c": ["00000","00000","01110","10000","10000","10001","01110"],
  "d": ["00001","00001","01111","10001","10001","10001","01111"],
  "e": ["00000","00000","01110","10001","11111","10000","01110"],
  "f": ["00110","01001","01000","11110","01000","01000","01000"],
  "g": ["00000","01111","10001","10001","01111","00001","01110"],
  "h": ["10000","10000","11110","10001","10001","10001","10001"],
  "i": ["00100","00000","01100","00100","00100","00100","01110"],
  "j": ["00010","00000","00110","00010","00010","10010","01100"],
  "k": ["10000","10000","10010","10100","11000","10100","10010"],
  "l": ["01100","00100","00100","00100","00100","00100","01110"],
  "m": ["00000","00000","11010","10101","10101","10101","10101"],
  "n": ["00000","00000","11110","10001","10001","10001","10001"],
  "o": ["00000","00000","01110","10001","10001","10001","01110"],
  "p": ["00000","11110","10001","10001","11110","10000","10000"],
  "q": ["00000","01111","10001","10001","01111","00001","00001"],
  "r": ["00000","00000","10110","11001","10000","10000","10000"],
  "s": ["00000","00000","01111","10000","01110","00001","11110"],
  "t": ["01000","01000","11100","01000","01000","01000","00110"],
  "u": ["00000","00000","10001","10001","10001","10011","01101"],
  "v": ["00000","00000","10001","10001","10001","01010","00100"],
  "w": ["00000","00000","10001","10101","10101","10101","01010"],
  "x": ["00000","00000","10001","01010","00100","01010","10001"],
  "y": ["00000","00000","10001","10001","01111","00001","01110"],
  "z": ["00000","00000","11111","00010","00100","01000","11111"],
  "0": ["01110","10001","10011","10101","11001","10001","01110"],
  "1": ["00100","01100","00100","00100","00100","00100","01110"],
  "2": ["01110","10001","00001","00110","01000","10000","11111"],
  "3": ["11111","00010","00100","00010","00001","10001","01110"],
  "4": ["00010","00110","01010","10010","11111","00010","00010"],
  "5": ["11111","10000","11110","00001","00001","10001","01110"],
  "6": ["00110","01000","10000","11110","10001","10001","01110"],
  "7": ["11111","00001","00010","00100","01000","01000","01000"],
  "8": ["01110","10001","10001","01110","10001","10001","01110"],
  "9": ["01110","10001","10001","01111","00001","00010","01100"],
  " ": ["00000","00000","00000","00000","00000","00000","00000"],
  ".": ["00000","00000","00000","00000","00000","01100","01100"],
  ",": ["00000","00000","00000","00000","01100","00100","01000"],
  ":": ["00000","01100","01100","00000","01100","01100","00000"],
  ";": ["00000","01100","01100","00000","01100","00100","01000"],
  "!": ["00100","00100","00100","00100","00100","00000","00100"],
  "?": ["01110","10001","00001","00110","00100","00000","00100"],
  "'": ["00100","00100","01000","00000","00000","00000","00000"],
  '"': ["01010","01010","01010","00000","00000","00000","00000"],
  "-": ["00000","00000","00000","01110","00000","00000","00000"],
  "\u2013": ["00000","00000","00000","01110","00000","00000","00000"],
  "\u2014": ["00000","00000","00000","11111","00000","00000","00000"],
  "/": ["00001","00010","00010","00100","01000","01000","10000"],
  "(": ["00010","00100","01000","01000","01000","00100","00010"],
  ")": ["01000","00100","00010","00010","00010","00100","01000"],
  "%": ["11001","11010","00010","00100","01000","01011","10011"],
  "$": ["00100","01111","10100","01110","00101","11110","00100"],
  "&": ["01100","10010","10100","01000","10101","10010","01101"],
  "+": ["00000","00100","00100","11111","00100","00100","00000"],
  "=": ["00000","00000","11111","00000","11111","00000","00000"],
  "\u00b7": ["00000","00000","00000","01100","01100","00000","00000"],
  "\u2022": ["00000","00000","01100","01100","01100","00000","00000"],
};

// ---------- text ----------
const CHAR_W = 6; // 5 px glyph + 1 px gap, per scale unit
const CHAR_H = 7;

function drawChar(ch, x, y, scale, color) {
  const g = FONT[ch] || FONT["?"];
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 5; c++) {
      if (g[r][c] === "1") fillRect(x + c * scale, y + r * scale, scale, scale, color);
    }
  }
}

function textWidth(text, scale) {
  if (!text) return 0;
  return text.length * CHAR_W * scale - scale;
}

function drawText(x, y, text, scale, color) {
  let cx = x;
  for (const ch of text) {
    drawChar(ch, cx, y, scale, color);
    cx += CHAR_W * scale;
  }
  return cx;
}

function drawTextCentered(cx, y, text, scale, color) {
  drawText(cx - Math.floor(textWidth(text, scale) / 2), y, text, scale, color);
}

// Greedy word wrap; returns lines that fit maxW. Never splits a word.
function wrapText(text, maxW, scale) {
  const words = text.split(" ");
  const lines = [];
  let cur = "";
  for (const w of words) {
    const trial = cur ? cur + " " + w : w;
    if (textWidth(trial, scale) <= maxW || !cur) {
      cur = trial;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// Draw wrapped text inside a box; returns y after last line.
function drawWrapped(x, y, text, maxW, scale, color, lineH) {
  const lines = wrapText(text, maxW, scale);
  const lh = lineH || (CHAR_H + 2) * scale;
  for (let i = 0; i < lines.length; i++) {
    drawText(x, y + i * lh, lines[i], scale, color);
  }
  return y + lines.length * lh;
}

// ---------- pictorial panels ----------
// All panels draw simple bold shapes on a pale background with a thin border.

// LEAD: tanker at sea with flames and smoke, mines in the water.
function drawTankerPanel(x, y, w, h) {
  fillRect(x, y, w, h, PALESKY);
  rectBorder(x, y, w, h, INK, 2);
  // sun
  disc(x + w - 52, y + 34, 20, YELLOW);
  // sea
  fillRect(x + 2, y + Math.floor(h * 0.62), w - 4, h - Math.floor(h * 0.62) - 2, SEA);
  fillRect(x + 2, y + Math.floor(h * 0.62), w - 4, 4, DEEPSEA);
  // distant tanker silhouette
  const dx = x + 24;
  const dy = y + Math.floor(h * 0.62) - 26;
  fillRect(dx, dy + 14, 120, 12, [60, 60, 62]);
  fillRect(dx + 96, dy, 16, 14, [60, 60, 62]);
  // main tanker hull
  const hx = x + Math.floor(w * 0.30);
  const hy = y + Math.floor(h * 0.62) - 34;
  poly(
    [
      [hx, hy + 22],
      [hx + 250, hy + 22],
      [hx + 232, hy + 46],
      [hx + 18, hy + 46],
    ],
    DARKRED
  );
  fillRect(hx + 8, hy + 22, 234, 6, BLACK);
  // deck: containers and bridge tower
  fillRect(hx + 20, hy + 2, 34, 20, GOLD);
  fillRect(hx + 58, hy + 2, 34, 20, BLUE);
  fillRect(hx + 96, hy + 2, 34, 20, GOLD);
  fillRect(hx + 196, hy - 22, 34, 44, WHITE);
  fillRect(hx + 200, hy - 18, 26, 5, INK);
  fillRect(hx + 200, hy - 8, 26, 5, INK);
  // funnel with flame
  fillRect(hx + 150, hy - 12, 26, 34, BLACK);
  tri(hx + 148, hy - 12, hx + 163, hy - 52, hx + 178, hy - 12, BRIGHTORANGE);
  tri(hx + 155, hy - 12, hx + 163, hy - 38, hx + 171, hy - 12, YELLOW);
  // big flame mid-deck
  tri(hx + 120, hy + 2, hx + 140, hy - 44, hx + 158, hy + 2, ORANGE);
  tri(hx + 128, hy + 2, hx + 140, hy - 28, hx + 150, hy + 2, YELLOW);
  // smoke puffs (deterministic positions)
  const puffs = [
    [hx + 140, hy - 58, 16],
    [hx + 118, hy - 76, 20],
    [hx + 152, hy - 84, 18],
    [hx + 132, hy - 100, 14],
    [hx + 168, hy - 62, 13],
  ];
  for (const [px, py, pr] of puffs) disc(px, py, pr, GREY);
  disc(hx + 140, hy - 58, 10, [150, 148, 142]);
  // mines in the water: spiky circles
  const mines = [
    [x + 52, y + h - 26],
    [x + w - 70, y + h - 20],
  ];
  for (const [mx, my] of mines) {
    disc(mx, my, 9, BLACK);
    for (let a = 0; a < 8; a++) {
      const rad = (a * Math.PI) / 4;
      line(mx, my, mx + Math.round(Math.cos(rad) * 15), my + Math.round(Math.sin(rad) * 15), BLACK);
    }
    disc(mx, my, 4, GREY);
  }
  // waves
  for (let i = 0; i < 5; i++) {
    const wx = x + 20 + i * 82;
    const wy = y + h - 44 + (i % 2) * 12;
    line(wx, wy, wx + 18, wy - 6, wx + 36, wy, WHITE);
  }
  // caption
  drawText(x + 8, y + h - 14, "A tanker burns in the Strait of Hormuz", 1, INK);
}

// KUWAIT: quadcopter drone over a radar station, blast star.
function drawDronePanel(x, y, w, h) {
  fillRect(x, y, w, h, PALESKY);
  rectBorder(x, y, w, h, INK, 2);
  // ground
  fillRect(x + 2, y + h - 22, w - 4, 20, [196, 178, 140]);
  // radar station building
  fillRect(x + 18, y + h - 52, 52, 30, WHITE);
  rectBorder(x + 18, y + h - 52, 52, 30, INK, 1);
  fillRect(x + 40, y + h - 66, 6, 16, INK);
  disc(x + 43, y + h - 70, 12, LIGHTGREY);
  line(x + 43, y + h - 70, x + 43, y + h - 82, INK);
  disc(x + 43, y + h - 82, 3, RED);
  // blast star
  const bx = x + w - 46;
  const by = y + h - 46;
  for (let a = 0; a < 8; a++) {
    const rad = (a * Math.PI) / 4;
    tri(
      bx,
      by,
      bx + Math.round(Math.cos(rad - 0.25) * 12),
      by + Math.round(Math.sin(rad - 0.25) * 12),
      bx + Math.round(Math.cos(rad) * 24),
      by + Math.round(Math.sin(rad) * 24),
      ORANGE
    );
  }
  disc(bx, by, 8, YELLOW);
  // drone: body + 4 rotors
  const dx = x + Math.floor(w * 0.52);
  const dy = y + 26;
  line(dx - 34, dy - 8, dx + 34, dy - 8, INK);
  line(dx - 34, dy + 8, dx + 34, dy + 8, INK);
  fillRect(dx - 14, dy - 7, 28, 14, BLACK);
  disc(dx - 34, dy - 12, 9, GREY);
  disc(dx + 34, dy - 12, 9, GREY);
  disc(dx - 34, dy + 12, 9, GREY);
  disc(dx + 34, dy + 12, 9, GREY);
  disc(dx, dy, 3, RED);
  // flight path dashes
  for (let i = 0; i < 4; i++) {
    fillRect(x + 14 + i * 12, y + 12 + i * 4, 7, 2, GREY);
  }
}

// EU: blue flag with circle of stars over a meeting table.
function drawEUPanel(x, y, w, h) {
  fillRect(x, y, w, h, PANELBG);
  rectBorder(x, y, w, h, INK, 2);
  // EU flag
  const fx = x + 14;
  const fy = y + 10;
  const fw = 62;
  const fh = 42;
  fillRect(fx, fy, fw, fh, BLUE);
  for (let a = 0; a < 12; a++) {
    const rad = (a * Math.PI) / 6 - Math.PI / 2;
    disc(fx + fw / 2 + Math.round(Math.cos(rad) * 14), fy + fh / 2 + Math.round(Math.sin(rad) * 14), 2, YELLOW);
  }
  // Italian flag (small, beside it)
  const ix = x + 86;
  fillRect(ix, fy, 18, 42, GREEN);
  fillRect(ix + 18, fy, 18, 42, WHITE);
  fillRect(ix + 36, fy, 18, 42, RED);
  // meeting table
  const ty = y + h - 34;
  fillRect(x + 14, ty, w - 28, 8, BROWN);
  fillRect(x + 22, ty + 8, 8, 16, BROWN);
  fillRect(x + w - 30, ty + 8, 8, 16, BROWN);
  // chairs / delegates: heads and shoulders
  for (let i = 0; i < 4; i++) {
    const cx = x + 34 + i * 34;
    disc(cx, ty - 12, 7, [220, 190, 160]);
    fillRect(cx - 10, ty - 4, 20, 6, [70, 70, 78]);
  }
  // papers on table
  fillRect(x + w / 2 - 14, ty - 6, 28, 5, WHITE);
}

// EBOLA: dark map blob with red outbreak markers and virus shapes.
function drawEbolaPanel(x, y, w, h) {
  fillRect(x, y, w, h, [232, 222, 205]);
  rectBorder(x, y, w, h, INK, 2);
  // stylised map of Africa
  poly(
    [
      [x + 30, y + 10],
      [x + 70, y + 7],
      [x + 90, y + 18],
      [x + 84, y + 40],
      [x + 64, y + 62],
      [x + 48, y + 66],
      [x + 34, y + 48],
      [x + 24, y + 26],
    ],
    [196, 168, 120]
  );
  // outbreak markers
  const marks = [
    [x + 56, y + 30],
    [x + 68, y + 42],
    [x + 46, y + 46],
    [x + 60, y + 56],
  ];
  for (const [mx, my] of marks) {
    disc(mx, my, 6, RED);
    disc(mx, my, 2, WHITE);
  }
  // virus shapes on the right
  const vx = x + w - 52;
  const vy = y + 30;
  disc(vx, vy, 14, DARKRED);
  for (let a = 0; a < 8; a++) {
    const rad = (a * Math.PI) / 4;
    line(vx, vy, vx + Math.round(Math.cos(rad) * 21), vy + Math.round(Math.sin(rad) * 21), DARKRED);
  }
  disc(vx, vy, 8, RED);
  const vx2 = x + w - 30;
  const vy2 = y + 66;
  disc(vx2, vy2, 9, DARKRED);
  for (let a = 0; a < 6; a++) {
    const rad = (a * Math.PI) / 3;
    line(vx2, vy2, vx2 + Math.round(Math.cos(rad) * 14), vy2 + Math.round(Math.sin(rad) * 14), DARKRED);
  }
}

// TARIFFS: bar chart with rising bars and a percent sign.
function drawTariffPanel(x, y, w, h) {
  fillRect(x, y, w, h, PANELBG);
  rectBorder(x, y, w, h, INK, 2);
  // axes
  line(x + 12, y + h - 18, x + w - 10, y + h - 18, INK);
  line(x + 12, y + 10, x + 12, y + h - 18, INK);
  // bars: China 20, Vietnam 35, India 25 (scaled)
  const bars = [
    [20, RED],
    [35, ORANGE],
    [25, BLUE],
  ];
  const bw = 26;
  const gap = 14;
  const base = y + h - 18;
  const maxH = h - 34;
  for (let i = 0; i < bars.length; i++) {
    const [v, col] = bars[i];
    const bh = Math.floor((v / 40) * maxH);
    const bx = x + 24 + i * (bw + gap);
    fillRect(bx, base - bh, bw, bh, col);
    drawText(bx + 2, base - bh - 12, v + "%", 1, INK);
  }
  // labels under bars
  drawText(x + 24, base + 4, "CHN", 1, INK);
  drawText(x + 24 + bw + gap, base + 4, "VNM", 1, INK);
  drawText(x + 24 + 2 * (bw + gap), base + 4, "IND", 1, INK);
}

// BANK OF KOREA: bank building with columns and a rising arrow, 3.25%.
function drawBankPanel(x, y, w, h) {
  fillRect(x, y, w, h, PANELBG);
  rectBorder(x, y, w, h, INK, 2);
  const bx = x + 16;
  const by = y + 18;
  const bw = w - 32;
  // pediment
  tri(bx, by + 14, bx + bw / 2, by, bx + bw, by + 14, INK);
  disc(bx + bw / 2, by + 9, 3, GOLD);
  // columns
  fillRect(bx, by + 16, bw, 4, INK);
  for (let i = 0; i < 4; i++) {
    const cx = bx + 8 + i * ((bw - 16) / 3);
    fillRect(cx, by + 22, 10, h - 52, INK);
  }
  fillRect(bx, by + h - 32, bw, 4, INK);
  // rising arrow (green)
  const ax = x + w - 46;
  const ay = y + h - 44;
  line(ax, ay, ax + 26, ay - 26, GREEN);
  line(ax + 26, ay - 26, ax + 18, ay - 26, GREEN);
  line(ax + 26, ay - 26, ax + 26, ay - 18, GREEN);
}

// BANGKOK: refinery towers with flames and smoke.
function drawRefineryPanel(x, y, w, h) {
  fillRect(x, y, w, h, PALESKY);
  rectBorder(x, y, w, h, INK, 2);
  // ground
  fillRect(x + 2, y + h - 14, w - 4, 12, [196, 178, 140]);
  // towers
  fillRect(x + 16, y + 26, 22, h - 40, GREY);
  fillRect(x + 46, y + 14, 26, h - 28, [90, 90, 96]);
  fillRect(x + 80, y + 32, 20, h - 46, GREY);
  // pipes
  line(x + 38, y + 40, x + 46, y + 40, INK);
  line(x + 72, y + 48, x + 80, y + 48, INK);
  // flames on the middle tower
  tri(x + 48, y + 14, x + 59, y - 6, x + 70, y + 14, ORANGE);
  tri(x + 53, y + 14, x + 59, y + 2, x + 65, y + 14, YELLOW);
  // smoke
  disc(x + 130, y + 18, 12, GREY);
  disc(x + 146, y + 10, 14, GREY);
  disc(x + 162, y + 20, 10, GREY);
  // small flame at base
  tri(x + 100, y + h - 14, x + 110, y + h - 34, x + 120, y + h - 14, ORANGE);
  tri(x + 105, y + h - 14, x + 110, y + h - 24, x + 115, y + h - 14, YELLOW);
  // warning triangle
  tri(x + w - 34, y + h - 34, x + w - 18, y + h - 34, x + w - 26, y + h - 50, GOLD);
  drawText(x + w - 29, y + h - 34, "!", 1, INK);
}

// ---------- layout ----------
const MX = 28; // left margin
const CW = 968; // content width (28..996)

// paper grain (deterministic, seeded)
function grain() {
  for (let i = 0; i < 2200; i++) {
    const x = Math.floor(rand() * W);
    const y = Math.floor(rand() * H);
    setPixel(x, y, [238, 233, 220]);
  }
}

function rule(y, thick) {
  fillRect(MX, y, CW, thick || 1, INK);
}

function drawMasthead() {
  fillRect(MX, 24, CW, 2, INK);
  drawTextCentered(512, 34, "THE WORLD", 11, INK);
  fillRect(MX, 118, CW, 2, INK);
  drawText(MX, 130, "Thursday, 26 November 2026", 2, INK);
  const right = "One day's world news";
  drawText(MX + CW - textWidth(right, 2), 130, right, 2, INK);
  rule(150, 1);
}

function drawLead() {
  const y0 = 162;
  // red kicker bar + kicker
  fillRect(MX, y0, 8, 14, RED);
  drawText(MX + 14, y0, "LEAD STORY \u2014 STRAIT OF HORMUZ", 2, RED);
  // headline, two balanced lines
  drawText(MX, 186, "MINES BLAST TWO TANKERS", 4, INK);
  drawText(MX, 222, "IN STRAIT OF HORMUZ", 4, INK);
  // standfirst, left column
  drawWrapped(
    MX,
    272,
    "Two oil tankers exploded and burned after hitting sea mines north of Khasab, Oman. One supertanker carried more than 2 million barrels of crude.",
    520,
    2,
    INK
  );
  drawWrapped(
    MX,
    352,
    "Iran's Revolutionary Guard claimed the attack. It is not independently confirmed.",
    520,
    2,
    INK
  );
  // pictorial panel, right
  drawTankerPanel(564, 272, 432, 156);
  rule(440, 1);
}

function drawRow2() {
  const y0 = 450;
  const colW = 476;
  const stories = [
    {
      x: MX,
      panel: drawDronePanel,
      headline: "DRONE ATTACK IN KUWAIT KILLS TWO ITALIANS",
      summary:
        "A drone hits a Kuwaiti air-defence station. Two Italians dead, two hurt. Italy and Kuwait blame Iran.",
    },
    {
      x: MX + colW + 16,
      panel: drawEUPanel,
      headline: "EU BUDGET SUMMIT ENDS IN DEADLOCK",
      summary:
        "Leaders fail on the 2028-2034 budget and a 45bn euro loan for Ukraine. Talks resume 17-18 December.",
    },
  ];
  for (const s of stories) {
    s.panel(s.x, y0, 150, 188);
    const tx = s.x + 162;
    const tw = colW - 162;
    drawWrapped(tx, y0, s.headline, tw, 3, INK, 27);
    const headLines = wrapText(s.headline, tw, 3).length;
    drawWrapped(tx, y0 + headLines * 27 + 8, s.summary, tw, 2, INK, 18);
  }
  vline(512, y0, 188, GREY);
  rule(660, 1);
}

function drawRow3() {
  const y0 = 670;
  const colW = 312;
  const stories = [
    {
      x: MX,
      panel: drawEbolaPanel,
      headline: "EBOLA IN CONGO PASSES 12,000 CASES",
      summary: "12,021 confirmed cases, 5,904 dead. Fighting near Bunia hampers tracing.",
    },
    {
      x: MX + colW + 16,
      panel: drawTariffPanel,
      headline: "US PROPOSES NEW TARIFFS ON 14 PARTNERS",
      summary: "China faces up to 20%, Vietnam 20-35%, India 17-25% after an 8-month probe.",
    },
    {
      x: MX + 2 * (colW + 16),
      panel: drawBankPanel,
      headline: "BANK OF KOREA LIFTS RATE TO 3.25%",
      summary: "A 25-point rise, the third since July, split 5-2. 2027 growth seen at 4.1%.",
    },
  ];
  for (const s of stories) {
    s.panel(s.x, y0, colW, 70);
    const hy = y0 + 78;
    drawWrapped(s.x, hy, s.headline, colW, 2, INK, 18);
    const headLines = wrapText(s.headline, colW, 2).length;
    drawWrapped(s.x, hy + headLines * 18 + 6, s.summary, colW, 2, INK, 18);
  }
  vline(MX + colW + 8, y0, 176, GREY);
  vline(MX + 2 * colW + 24, y0, 176, GREY);
  rule(856, 1);
}

function drawRow4() {
  const y0 = 866;
  drawRefineryPanel(MX, y0, 220, 92);
  const tx = MX + 236;
  const tw = CW - 236;
  drawText(tx, y0 + 6, "BLAST HALTS BANGKOK OIL REFINERY", 3, INK);
  drawWrapped(
    tx,
    y0 + 36,
    "At least 9 hurt, 4 critically, in a blast at the Bangchak refinery in Phra Khanong. The 120,000-barrel-a-day plant shut down.",
    tw,
    2,
    INK,
    18
  );
  rule(968, 1);
}

function drawFooter() {
  drawTextCentered(
    512,
    980,
    "THE WORLD \u2014 Thursday, 26 November 2026 \u00b7 All stories verified against wire reports of the day",
    1,
    INK
  );
}

// ---------- main ----------
function main() {
  grain();
  drawMasthead();
  drawLead();
  drawRow2();
  drawRow3();
  drawRow4();
  drawFooter();

  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const resolved = outDir.startsWith("/") ? outDir : join(scriptDir, outDir);
  mkdirSync(resolved, { recursive: true });
  const png = encodePNG();
  writeFileSync(join(resolved, "entry.png"), png);
}

main();
