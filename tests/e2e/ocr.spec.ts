import { jsPDF } from 'jspdf'
import { expect, goTo, signIn, test } from './helpers'

const SLIP = ['Testfield Civil Group Inc.', 'DATE 2031-05-05', 'START TIME 09:00', 'END TIME 11:00', 'PICKUP North Pit, Milton',
  'DELIVER TO 10 Test Road, Toronto', 'MATERIAL Screened topsoil', 'NO. OF LOADS 4']
const INVOICE = ['Invoice No: 7781', 'Invoice Date: 2026-12-01', 'Brake repair labour 4 110.00 440.00', 'Subtotal 440.00', 'HST 57.20', 'Total 497.20']

test('a slip photo that is not a sample is read on the device and flagged for checking', async ({ page }) => {
  await signIn(page)
  const png = await page.evaluate((rows) => {
    const canvas = document.createElement('canvas')
    canvas.width = 1000
    canvas.height = 700
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 1000, 700)
    ctx.fillStyle = '#000'
    ctx.font = '30px Helvetica, Arial, sans-serif'
    rows.forEach((row, i) => ctx.fillText(row, 60, 80 + i * 70))
    return canvas.toDataURL('image/png').split(',')[1]
  }, SLIP)
  await goTo(page, 'New load')
  await page.getByTestId('slip-input').setInputFiles({ name: 'scan.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  await expect(page.getByText('Read on this device (OCR)')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('Sample reading')).toHaveCount(0)
  await expect(page.getByLabel('Pickup location *')).toHaveValue('North Pit, Milton')
  await expect(page.getByLabel('Scheduled pickup *')).toHaveValue('2031-05-05T09:00')
  await expect(page.getByLabel('Material')).toHaveValue('Screened topsoil')
  await expect(page.locator('[data-warn]').first()).toBeVisible()
})

test('a PDF invoice prefills a vendor purchase and is attached to it', async ({ page }) => {
  const pdf = new jsPDF()
  INVOICE.forEach((row, i) => pdf.text(row, 20, 30 + i * 12))
  await signIn(page)
  await goTo(page, 'Vendors')
  await page.locator('tbody tr').first().click()
  await page.getByLabel('Invoice file').setInputFiles({ name: 'invoice.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf.output('arraybuffer')) })
  await expect(page.getByLabel('Item *')).toHaveValue('Brake repair labour', { timeout: 60_000 })
  await expect(page.getByLabel('Date *')).toHaveValue('2026-12-01')
  await expect(page.getByLabel('Quantity *')).toHaveValue('4')
  await expect(page.getByLabel('Unit cost ($) *')).toHaveValue('110')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('row', { name: /Brake repair labour/ }).getByRole('button', { name: 'View' })).toBeVisible()
})
