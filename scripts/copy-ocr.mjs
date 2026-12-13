// Copies the OCR worker, engine and English data into public/ocr so the app serves them itself
// and nothing is fetched from a third-party CDN. Runs before dev and build.
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'

const out = 'public/ocr'
mkdirSync(out, { recursive: true })
copyFileSync('node_modules/tesseract.js/dist/worker.min.js', `${out}/worker.min.js`)
for (const name of readdirSync('node_modules/tesseract.js-core'))
  if (name.endsWith('-lstm.wasm.js')) copyFileSync(`node_modules/tesseract.js-core/${name}`, `${out}/${name}`)
copyFileSync('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', `${out}/eng.traineddata.gz`)
