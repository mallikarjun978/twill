/**
 * Draws the six-colour TWILL coin ring and writes the PNG icons the manifest
 * needs. Pure Node (zlib only) so the repo gains no image dependency.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const here = dirname(fileURLToPath(import.meta.url))
const outDir = resolve(here, '../client/public/icons')

const toRgb = (hex) => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
]

const SEAT_COLORS = ['#ff3d68', '#3aa7ff', '#2fe6a1', '#ffb938', '#a78bfa', '#ff7ac6'].map(toRgb)
const BG = [7, 11, 20]
const INK = [248, 251, 255]

const CRC_TABLE = (() => {
  const table = new Int32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c
  }
  return table
})()

function crc32(buffer) {
  let crc = -1
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ -1) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([length, body, crc])
}

function encodePng(size, rgba) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = 6
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0
    Buffer.from(rgba.buffer, rgba.byteOffset + y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** Paint helper over a supersampled canvas; coordinates are 0..1. */
function createSurface(size, scale) {
  const dim = size * scale
  const pixels = new Float32Array(dim * dim * 4)

  const blend = (x, y, rgb, alpha) => {
    if (x < 0 || y < 0 || x >= dim || y >= dim) return
    const offset = (y * dim + x) * 4
    const a = Math.min(1, Math.max(0, alpha))
    pixels[offset] = pixels[offset] * (1 - a) + rgb[0] * a
    pixels[offset + 1] = pixels[offset + 1] * (1 - a) + rgb[1] * a
    pixels[offset + 2] = pixels[offset + 2] * (1 - a) + rgb[2] * a
    pixels[offset + 3] = pixels[offset + 3] * (1 - a) + 255 * a
  }

  const roundedBox = (x0, y0, x1, y1, radius, rgb, alpha = 1) => {
    const r = radius
    const px0 = Math.max(0, Math.floor(x0 * dim))
    const py0 = Math.max(0, Math.floor(y0 * dim))
    const px1 = Math.min(dim - 1, Math.ceil(x1 * dim))
    const py1 = Math.min(dim - 1, Math.ceil(y1 * dim))
    for (let y = py0; y <= py1; y += 1) {
      const ny = (y + 0.5) / dim
      for (let x = px0; x <= px1; x += 1) {
        const nx = (x + 0.5) / dim
        const dx = Math.max(x0 + r - nx, 0, nx - (x1 - r))
        const dy = Math.max(y0 + r - ny, 0, ny - (y1 - r))
        const outside = Math.hypot(dx, dy)
        if (outside <= r) blend(x, y, rgb, alpha)
      }
    }
  }

  const ring = (radius, width, rgb, fromDeg, toDeg, alpha = 1) => {
    const outer = radius + width / 2
    const inner = radius - width / 2
    const px0 = Math.floor((0.5 - outer) * dim)
    const py0 = Math.floor((0.5 - outer) * dim)
    const px1 = Math.ceil((0.5 + outer) * dim)
    const py1 = Math.ceil((0.5 + outer) * dim)
    for (let y = Math.max(0, py0); y < Math.min(dim, py1); y += 1) {
      for (let x = Math.max(0, px0); x < Math.min(dim, px1); x += 1) {
        const dx = (x + 0.5) / dim - 0.5
        const dy = (y + 0.5) / dim - 0.5
        const distance = Math.hypot(dx, dy)
        if (distance < inner || distance > outer) continue
        let angle = (Math.atan2(dy, dx) * 180) / Math.PI
        if (angle < 0) angle += 360
        if (fromDeg <= toDeg ? angle >= fromDeg && angle <= toDeg : angle >= fromDeg || angle <= toDeg) {
          blend(x, y, rgb, alpha)
        }
      }
    }
  }

  const downsample = () => {
    const out = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        let r = 0
        let g = 0
        let b = 0
        let a = 0
        for (let sy = 0; sy < scale; sy += 1) {
          for (let sx = 0; sx < scale; sx += 1) {
            const offset = ((y * scale + sy) * dim + (x * scale + sx)) * 4
            const alpha = pixels[offset + 3] / 255
            r += pixels[offset] * alpha
            g += pixels[offset + 1] * alpha
            b += pixels[offset + 2] * alpha
            a += alpha
          }
        }
        const offset = (y * size + x) * 4
        const samples = scale * scale
        if (a > 0) {
          out[offset] = Math.round(r / a)
          out[offset + 1] = Math.round(g / a)
          out[offset + 2] = Math.round(b / a)
        }
        out[offset + 3] = Math.round((a / samples) * 255)
      }
    }
    return out
  }

  return { roundedBox, ring, downsample }
}

function drawIcon(size, { maskable = false } = {}) {
  const surface = createSurface(size, size <= 192 ? 4 : 3)
  surface.roundedBox(0, 0, 1, 1, maskable ? 0 : 0.22, BG, 1)

  // Six seat coins wrapped into one ring, with a gap between neighbours.
  SEAT_COLORS.forEach((rgb, index) => {
    const start = index * 60 + 4
    surface.ring(0.29, 0.072, rgb, start, start + 52)
  })

  // A white "T" thread through the middle.
  surface.roundedBox(0.315, 0.285, 0.685, 0.372, 0.028, INK, 1)
  surface.roundedBox(0.455, 0.285, 0.545, 0.715, 0.028, INK, 1)

  return encodePng(size, surface.downsample())
}

mkdirSync(outDir, { recursive: true })
const outputs = [
  ['icon-192.png', drawIcon(192)],
  ['icon-512.png', drawIcon(512)],
  ['icon-maskable-512.png', drawIcon(512, { maskable: true })],
  ['apple-touch-icon.png', drawIcon(180, { maskable: true })],
  ['favicon-64.png', drawIcon(64)],
]

for (const [name, buffer] of outputs) {
  writeFileSync(resolve(outDir, name), buffer)
  console.log(`${name} ${Math.round(buffer.length / 1024)} kB`)
}
