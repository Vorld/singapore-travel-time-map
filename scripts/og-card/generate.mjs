// Renders card.html to web/public/og.png (1200x630) with headless Chrome.
// Usage: node scripts/og-card/generate.mjs
// Fonts are inlined as base64 so the page renders standalone under file://.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const fonts = join(repoRoot, 'web', 'public', 'fonts')
const b64 = (file) => readFileSync(join(fonts, file)).toString('base64')

const html = readFileSync(join(repoRoot, 'scripts', 'og-card', 'card.html'), 'utf8')
  .replace('{{LTA_FONT_B64}}', b64('LTAIdentity-Medium.woff2'))
  .replace('{{STROUDLEY_FONT_B64}}', b64('Stroudley-Regular.woff2'))

const workDir = mkdtempSync(join(tmpdir(), 'og-card-'))
const page = join(workDir, 'card.html')
writeFileSync(page, html)

const out = join(repoRoot, 'web', 'public', 'og.png')
const chrome = process.env.CHROME_BIN ?? 'google-chrome'
execFileSync(chrome, [
  '--headless=new',
  '--force-device-scale-factor=1',
  '--window-size=1200,630',
  '--hide-scrollbars',
  `--screenshot=${out}`,
  `file://${page}`,
])
console.log(`wrote ${out}`)
