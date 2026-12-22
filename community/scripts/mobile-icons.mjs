// Android launcher sizes derived from the same F edition artwork as the web app.
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'

const icon = fileURLToPath(new URL('../../public/pinax-icon-512.png', import.meta.url))
const base = fileURLToPath(new URL('../../android/app/src/main/res/', import.meta.url))
for (const [density, scale] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  const prefix = base + 'mipmap-' + density + '/ic_launcher'
  const size = 48 * scale
  await sharp(icon)
    .resize(size)
    .png()
    .toFile(prefix + '.png')
  const mask = Buffer.from(
    '<svg width="' + size + '" height="' + size + '"><circle cx="50%" cy="50%" r="50%"/></svg>',
  )
  await sharp(icon)
    .resize(size)
    .flatten({ background: '#111111' })
    .ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toFile(prefix + '_round.png')
  const gap = 14 * scale
  await sharp(icon)
    .resize(80 * scale)
    .extend({ top: gap, left: gap, right: gap, bottom: gap, background: '#111111' })
    .png()
    .toFile(prefix + '_foreground.png')
}
