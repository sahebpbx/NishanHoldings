// Writes the two fictional sample slips to samples/ and public/samples/, dated today.
// Usage: start the dev server, then `npx tsx scripts/make-samples.ts`
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const base = process.env.APP_URL ?? 'http://localhost:5173'
const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date())
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto(`${base}/login`)
const manifest: Record<string, { date: string; sha256: string }> = {}
for (const kind of ['printed', 'handwritten']) {
  const bytes = Buffer.from(
    await page.evaluate(async ([kind, date]) => {
      // Served by Vite, so this runs the same drawing code the app uses
      const module = await import(/* @vite-ignore */ '/src/features/slips/samples.ts' as string)
      const file: File = await module.drawSample(kind, date)
      return Array.from(new Uint8Array(await file.arrayBuffer()))
    }, [kind, date]),
  )
  for (const dir of ['samples', 'public/samples']) {
    mkdirSync(dir, { recursive: true })
    writeFileSync(`${dir}/sample-${kind}-slip.png`, bytes)
  }
  manifest[kind] = { date, sha256: createHash('sha256').update(bytes).digest('hex') }
}
writeFileSync('public/samples/manifest.json', JSON.stringify(manifest, null, 2))
await browser.close()
console.log(`Sample slips written, dated ${date}`)
