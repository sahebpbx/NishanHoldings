// Two fictional slips, drawn on a canvas so they carry today's date. The same values form the
// "Sample reading", so the image and the reading can never disagree.
import '@fontsource/caveat/600.css'
import type { SlipReading, SlipConfidence } from '../../../supabase/functions/_shared/slip'

export type SampleKind = 'printed' | 'handwritten'
export const SAMPLE_LABELS: Record<SampleKind, string> = { printed: 'Printed order slip', handwritten: 'Handwritten load ticket' }

const v = (value: string | null, confidence: SlipConfidence = 'high') => ({ value, confidence })

export function sampleReading(kind: SampleKind, date: string): SlipReading {
  return kind === 'printed'
    ? {
        slip_number: v('PV-10482'), client_name: v('Maple Sample Excavating Inc.'), date: v(date), start_time: v('17:00'), end_time: v('19:00'),
        pickup: v('Pit 4, 1200 Quarry Line, Milton'), destination: v('85 Gravel Road, Mississauga'), material: v('Gravel (Granular A)'),
        weight: v('14.5'), weight_unit: v('t'), number_of_loads: v('3'), truck_number: v(null), driver_name: v(null), amount: v('975.00'),
        signature_present: { value: true, confidence: 'high' },
      }
    : {
        slip_number: v('48317'), client_name: v('Placeholder Pav.', 'medium'), date: v(date), start_time: v('18:00'), end_time: v(null, 'low'),
        pickup: v('40 Fill Site Drive, Hamilton'), destination: v('Yard B, 300 Demo Parkway, Hamilton', 'medium'), material: v('Clean fill', 'medium'),
        weight: v('12.8', 'low'), weight_unit: v('t'), number_of_loads: v('2'), truck_number: v('108'), driver_name: v('Q. Sampleton', 'medium'),
        amount: v(null), signature_present: { value: true, confidence: 'medium' },
      }
}

function signature(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.strokeStyle = '#1d3a8a'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.bezierCurveTo(x + 30, y - 45, x + 55, y + 20, x + 80, y - 12)
  ctx.bezierCurveTo(x + 105, y - 40, x + 120, y + 18, x + 160, y - 8)
  ctx.quadraticCurveTo(x + 190, y - 26, x + 240, y - 4)
  ctx.stroke()
}

export async function drawSample(kind: SampleKind, date: string): Promise<File> {
  await document.fonts.load('600 40px Caveat')
  const r = sampleReading(kind, date)
  const canvas = document.createElement('canvas')
  canvas.width = 1000
  canvas.height = 1300
  const ctx = canvas.getContext('2d')!
  const printed = kind === 'printed'

  ctx.fillStyle = printed ? '#ffffff' : '#f7f1dc'
  ctx.fillRect(0, 0, 1000, 1300)
  ctx.strokeStyle = printed ? '#111827' : '#8a7f5c'
  ctx.lineWidth = 3
  ctx.strokeRect(40, 40, 920, 1220)

  const text = (value: string, x: number, y: number, font: string, colour = '#111827') => {
    ctx.font = font
    ctx.fillStyle = colour
    ctx.fillText(value, x, y)
  }
  text(printed ? r.client_name.value! : 'LOAD TICKET', 80, 120, 'bold 40px Helvetica, Arial, sans-serif')
  text(printed ? 'Hauling order slip  ·  FICTIONAL SAMPLE' : 'Sample hauling pad  ·  FICTIONAL SAMPLE', 80, 160, '22px Helvetica, Arial, sans-serif', '#4b5563')
  text(`No. ${r.slip_number.value}`, 700, 120, 'bold 36px "Courier New", monospace', '#b91c1c')

  const hand = (value: string | null) => value ?? ''
  const niceDate = date
  const rows: [string, string][] = [
    ...(printed ? [] : [['Customer', hand(r.client_name.value)] as [string, string]]),
    ['Date', niceDate],
    ['Start time', hand(r.start_time.value)],
    ['End time', hand(r.end_time.value)],
    ['Pickup', hand(r.pickup.value)],
    ['Deliver to', hand(r.destination.value)],
    ['Material', hand(r.material.value)],
    ['Weight per load', r.weight.value ? `${r.weight.value} ${r.weight_unit.value}` : ''],
    ['No. of loads', hand(r.number_of_loads.value)],
    ['Truck no.', hand(r.truck_number.value)],
    ['Driver', hand(r.driver_name.value)],
    ['Amount (before tax)', r.amount.value ? `$${r.amount.value}` : ''],
  ]
  rows.forEach(([label, value], i) => {
    const y = 250 + i * 66
    text(label.toUpperCase(), 80, y, 'bold 19px Helvetica, Arial, sans-serif', '#4b5563')
    ctx.strokeStyle = printed ? '#d1d5db' : '#b9ad85'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(340, y + 10)
    ctx.lineTo(920, y + 10)
    ctx.stroke()
    ctx.save()
    ctx.translate(355, y)
    if (!printed) ctx.rotate((((i % 3) - 1) * 0.6 * Math.PI) / 180)
    text(value, 0, 0, printed ? '28px "Courier New", monospace' : '600 42px Caveat, cursive', printed ? '#111827' : '#1d3a8a')
    ctx.restore()
  })
  // The handwritten slip has a smudged end time and weight, matching the low-confidence reading
  if (!printed) {
    const smudge = (x: number, y: number, radius: number, alpha: number) => {
      const g = ctx.createRadialGradient(x, y, 2, x, y, radius)
      g.addColorStop(0, `rgba(70,60,40,${alpha})`)
      g.addColorStop(1, 'rgba(70,60,40,0)')
      ctx.fillStyle = g
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    }
    smudge(400, 438, 70, 0.75)
    smudge(385, 702, 55, 0.35)
  }
  text('CUSTOMER SIGNATURE', 80, 1130, 'bold 19px Helvetica, Arial, sans-serif', '#4b5563')
  signature(ctx, 370, 1130)
  text('All names, addresses and numbers on this slip are invented for demonstration.', 80, 1220, '18px Helvetica, Arial, sans-serif', '#6b7280')

  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not draw the sample'))), 'image/png'))
  return new File([blob], `sample-${kind}-slip.png`, { type: 'image/png' })
}
