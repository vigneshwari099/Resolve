/**
 * Deterministic canonical brand icon PNG generator for Resolve.
 * Renders exact supersampled anti-aliased PNG icons matching the canonical
 * 512x512 vector geometry in public/brand/resolve-logo.svg and
 * public/brand/resolve-logo-maskable.svg without external binary dependencies.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

// Exact canonical linear gradient stops (#7E66DF -> #6850C5 -> #4C36A3)
const GRADIENT_STOPS = [
  { t: 0.0, r: 0x7e, g: 0x66, b: 0xdf },
  { t: 0.48, r: 0x68, g: 0x50, b: 0xc5 },
  { t: 1.0, r: 0x4c, g: 0x36, b: 0xa3 },
];

// Canonical double-check segments on 512x512 canvas
const CHECK_SEGMENTS = [
  [98, 259, 172, 333],
  [172, 333, 312, 179],
  [256, 315, 274, 333],
  [274, 333, 414, 179],
];

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function sampleGradient(x, y) {
  // Vector from (64, 32) to (448, 480)
  const gx = 448 - 64;
  const gy = 480 - 32;
  const lenSq = gx * gx + gy * gy;
  const t = clamp(((x - 64) * gx + (y - 32) * gy) / lenSq, 0, 1);

  for (let i = 0; i < GRADIENT_STOPS.length - 1; i++) {
    const a = GRADIENT_STOPS[i];
    const b = GRADIENT_STOPS[i + 1];
    if (t >= a.t && t <= b.t) {
      const f = (t - a.t) / (b.t - a.t);
      return [
        a.r + (b.r - a.r) * f,
        a.g + (b.g - a.g) * f,
        a.b + (b.b - a.b) * f,
      ];
    }
  }
  const last = GRADIENT_STOPS[GRADIENT_STOPS.length - 1];
  return [last.r, last.g, last.b];
}

function sdRoundedRect(x, y, cx, cy, halfW, halfH, r) {
  const qx = Math.abs(x - cx) - (halfW - r);
  const qy = Math.abs(y - cy) - (halfH - r);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 0 ? clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1) : 0;
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.hypot(px - projX, py - projY);
}

function renderIcon({ size, rounded, strokeWidth, symbolScale, includeRim, supersample }) {
  const rgba = Buffer.alloc(size * size * 4);
  const halfStroke = strokeWidth / 2;
  const invScale = 1 / symbolScale;
  const samples = supersample * supersample;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (let sy = 0; sy < supersample; sy++) {
        for (let sx = 0; sx < supersample; sx++) {
          const u = (px + (sx + 0.5) / supersample) / size;
          const v = (py + (sy + 0.5) / supersample) / size;
          const x = u * 512;
          const y = v * 512;

          let bgAlpha = 1;
          if (rounded) {
            const dRect = sdRoundedRect(x, y, 256, 256, 256, 256, 116);
            if (dRect > 0) {
              bgAlpha = 0;
            }
          }

          if (bgAlpha === 0) {
            continue;
          }

          let [r, g, b] = sampleGradient(x, y);

          // Subtle inner rim highlight matching canonical SVG
          if (includeRim && rounded) {
            const dRim = Math.abs(sdRoundedRect(x, y, 256, 256, 253, 253, 113));
            if (dRim <= 2) {
              const rimAlpha = 0.12 * (1 - y / 512);
              r = r * (1 - rimAlpha) + 255 * rimAlpha;
              g = g * (1 - rimAlpha) + 255 * rimAlpha;
              b = b * (1 - rimAlpha) + 255 * rimAlpha;
            }
          }

          // Transform point into double-check coordinate space
          const cx = (x - 256) * invScale + 256;
          const cy = (y - 256) * invScale + 256;

          let minD = Infinity;
          for (let i = 0; i < CHECK_SEGMENTS.length; i++) {
            const seg = CHECK_SEGMENTS[i];
            const d = distToSegment(cx, cy, seg[0], seg[1], seg[2], seg[3]);
            if (d < minD) minD = d;
          }

          if (minD <= halfStroke) {
            r = 255;
            g = 255;
            b = 255;
          }

          accR += r * bgAlpha;
          accG += g * bgAlpha;
          accB += b * bgAlpha;
          accA += bgAlpha;
        }
      }

      const idx = (py * size + px) * 4;
      if (accA > 0) {
        rgba[idx] = Math.round(clamp(accR / accA, 0, 255));
        rgba[idx + 1] = Math.round(clamp(accG / accA, 0, 255));
        rgba[idx + 2] = Math.round(clamp(accB / accA, 0, 255));
        rgba[idx + 3] = Math.round(clamp((accA / samples) * 255, 0, 255));
      } else {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
      }
    }
  }

  return encodePngRGBA(size, size, rgba);
}

// CRC32 table for valid PNG chunk checksums
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRGBA(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const TARGETS = [
  {
    file: 'favicon-16x16.png',
    size: 16,
    rounded: true,
    strokeWidth: 44,
    symbolScale: 1.02,
    includeRim: false,
    supersample: 8,
  },
  {
    file: 'favicon-32x32.png',
    size: 32,
    rounded: true,
    strokeWidth: 40,
    symbolScale: 1.0,
    includeRim: false,
    supersample: 6,
  },
  {
    file: 'apple-touch-icon.png',
    size: 180,
    rounded: false, // iOS applies its own squircle mask; opaque full-bleed prevents black corners
    strokeWidth: 38,
    symbolScale: 0.86,
    includeRim: false,
    supersample: 4,
  },
  {
    file: 'pwa-192x192.png',
    size: 192,
    rounded: true,
    strokeWidth: 38,
    symbolScale: 1.0,
    includeRim: true,
    supersample: 4,
  },
  {
    file: 'pwa-512x512.png',
    size: 512,
    rounded: true,
    strokeWidth: 38,
    symbolScale: 1.0,
    includeRim: true,
    supersample: 3,
  },
  {
    file: 'pwa-maskable-512x512.png',
    size: 512,
    rounded: false, // Full-bleed background for adaptive Android masks
    strokeWidth: 38,
    symbolScale: 0.72, // Safe-area padding (~18% all sides)
    includeRim: false,
    supersample: 3,
  },
];

fs.mkdirSync(PUBLIC_DIR, { recursive: true });

for (const target of TARGETS) {
  const png = renderIcon(target);
  const outPath = path.join(PUBLIC_DIR, target.file);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${target.file} (${target.size}x${target.size}, ${png.length} bytes)`);
}
