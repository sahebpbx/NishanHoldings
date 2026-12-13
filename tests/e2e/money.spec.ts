import { readFileSync } from 'node:fs'
import { createLoad, expect, goTo, signIn, test, toronto } from './helpers'

const cases = [
  // Ontario: 2 loads x $325 = $650.00, HST 13% = $84.50
  { client: 'Maple Sample Excavating Inc.', quantity: '2', subtotal: '$650.00', tax: '$84.50', total: '$734.50', label: 'HST 13%' },
  // Alberta: 1 load x $450 = $450.00, GST 5% = $22.50
  { client: 'Sample Prairie Contractors Ltd.', quantity: '1', subtotal: '$450.00', tax: '$22.50', total: '$472.50', label: 'GST 5%' },
]

for (const c of cases) {
  test(`invoice, PDF and cheque: ${c.label}`, async ({ page }) => {
    await signIn(page)
    const day = toronto()
    const number = await createLoad(page, { client: c.client, quantity: c.quantity, pickup: `${day}T20:00`, delivery: `${day}T22:00` })
    const card = page.getByTestId(`card-${number}`)
    await card.getByRole('button', { name: 'Assign' }).click()
    await page.getByRole('dialog').getByLabel('Driver').selectOption({ label: 'Drew Demoson' })
    await page.getByRole('dialog').getByLabel('Truck').selectOption({ label: 'T-101 · Tri-axle dump' })
    await page.keyboard.press('Escape')
    await card.getByRole('button', { name: 'Start' }).click()
    await card.getByRole('button', { name: 'Complete' }).click()
    await expect(page.getByTestId('column-completed').getByTestId(`card-${number}`)).toBeVisible()

    await goTo(page, 'Invoicing')
    await page.getByRole('button', { name: new RegExp(c.client.replace('.', '\\.')) }).click()
    await page.getByLabel('Select all loads').uncheck()
    await page.getByLabel(`Include ${number}`).check()
    await expect(page.getByTestId('invoice-total')).toHaveText(c.total)
    await page.getByRole('button', { name: 'Generate invoice' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Generate invoice' }).click()
    await expect(page.getByRole('heading', { name: /Invoice INV-/ })).toBeVisible()
    await expect(page.getByTestId('invoice-total')).toHaveText(c.total)
    for (const amount of [c.subtotal, c.tax]) await expect(page.getByRole('definition').filter({ hasText: amount })).toHaveCount(1)
    await expect(page.getByRole('cell', { name: new RegExp(c.label) })).toBeVisible()

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download PDF' }).click()
    const pdf = readFileSync((await (await download).path())!)
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    // The figures printed on the PDF are the ones on screen
    for (const amount of [c.subtotal, c.tax, c.total]) expect(pdf.toString('latin1')).toContain(amount)

    await page.getByRole('button', { name: 'Record cheque' }).click()
    await page.getByLabel('Cheque number *').fill('9001')
    await page.getByLabel('Cheque image').setInputFiles('samples/sample-printed-slip.png')
    await page.getByRole('button', { name: 'Record payment' }).click()
    await expect(page.getByTestId('invoice-balance')).toHaveText('$0.00')
    await expect(page.getByText('Paid', { exact: true })).toBeVisible()
    await page.getByRole('link', { name: new RegExp(number) }).click()
    await expect(page.getByText('Payment received').first()).toBeVisible()

    // The same load cannot be invoiced twice
    await goTo(page, 'Invoicing')
    await page.getByLabel('Client').selectOption({ index: cases.indexOf(c) === 0 ? 3 : 5 })
    await expect(page.getByLabel(`Include ${number}`)).toHaveCount(0)
  })
}

test('driver pay for hourly and distance drivers matches hand arithmetic', async ({ page }) => {
  await signIn(page)
  await goTo(page, 'Driver pay')
  await expect(page.getByText('Gross pay only. Deductions are handled in payroll software.')).toBeVisible()
  await page.getByRole('button', { name: 'Calculate pay' }).click()
  await expect(page.getByText('Draft', { exact: true })).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'CSV' }).click()
  const [, ...rows] = readFileSync((await (await download).path())!, 'utf8').split('\r\n').map((r) => r.split(','))
  const types = new Set<string>()
  let total = 0
  for (const [, , , , type, units, , rate, pay] of rows) {
    types.add(type)
    // Whole cents, rounded half up, as the database does
    expect(Math.round(Number(pay) * 100)).toBe(Math.floor((Math.round(Number(units) * 100) * Math.round(Number(rate) * 10000)) / 10000 + 0.5))
    total += Math.round(Number(pay) * 100)
  }
  expect([...types].sort()).toEqual(['distance', 'hourly'])
  const shown = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(total / 100)
  await expect(page.getByRole('heading', { name: `${shown} gross` })).toBeVisible()
  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByRole('button', { name: 'Discard' })).toHaveCount(0)
})
