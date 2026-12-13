// Reads the text of a slip or invoice inside the browser. Nothing is sent to a reading service.
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { TextLine } from './text'

const MAX_PAGES = 3
const MAX_EDGE = 2500

async function recognise(canvases: HTMLCanvasElement[]): Promise<TextLine[]> {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('eng', 1, { workerPath: '/ocr/worker.min.js', corePath: '/ocr', langPath: '/ocr' })
  try {
    const lines: TextLine[] = []
    for (const canvas of canvases) {
      const { data } = await worker.recognize(canvas, {}, { blocks: true })
      for (const block of data.blocks ?? [])
        for (const paragraph of block.paragraphs)
          for (const line of paragraph.lines) lines.push({ text: line.text.trim(), confidence: line.confidence })
    }
    return lines.filter((l) => l.text)
  } finally {
    await worker.terminate()
  }
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return { canvas, ctx }
}

async function readImage(file: File) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const { canvas, ctx } = canvasOf(bitmap.width * scale, bitmap.height * scale)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return recognise([canvas])
}

/** A digital PDF already contains its text, which is exact. Only a scanned PDF needs OCR. */
async function readPdf(file: File): Promise<TextLine[]> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const pdf = await task.promise
    const pages = await Promise.all(Array.from({ length: Math.min(pdf.numPages, MAX_PAGES) }, (_, i) => pdf.getPage(i + 1)))
    const text: TextLine[] = []
    for (const page of pages) {
      const rows: { y: number; parts: { x: number; str: string }[] }[] = []
      for (const item of (await page.getTextContent()).items) {
        if (!('str' in item) || !item.str.trim()) continue
        const [x, y] = [item.transform[4], item.transform[5]]
        let row = rows.find((r) => Math.abs(r.y - y) < 4)
        if (!row) rows.push((row = { y, parts: [] }))
        row.parts.push({ x, str: item.str.trim() })
      }
      rows.sort((a, b) => b.y - a.y)
      for (const row of rows) text.push({ text: row.parts.sort((a, b) => a.x - b.x).map((p) => p.str).join(' '), confidence: 99 })
    }
    if (text.map((l) => l.text).join('').length >= 20) return text

    const canvases: HTMLCanvasElement[] = []
    for (const page of pages) {
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: MAX_EDGE / Math.max(base.width, base.height) })
      const { canvas } = canvasOf(viewport.width, viewport.height)
      await page.render({ canvas, viewport }).promise
      canvases.push(canvas)
    }
    return recognise(canvases)
  } finally {
    await task.destroy()
  }
}

export function readText(file: File, timeoutMs = 90_000): Promise<TextLine[]> {
  const work = file.type === 'application/pdf' ? readPdf(file) : readImage(file)
  return Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Reading took too long.')), timeoutMs))])
}
