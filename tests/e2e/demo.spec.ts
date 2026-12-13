// docs/DEMO_SCRIPT.md, step by step, with everything outside this machine blocked
import { drag, expect, goTo, test } from './helpers'

test('the demo script runs start to finish without internet', async ({ page }) => {
  test.setTimeout(150_000)
  const outside: string[] = []
  await page.route((url) => url.protocol.startsWith('http') && url.hostname !== 'localhost', (route) => {
    outside.push(route.request().url())
    return route.abort()
  })
  const shot = async (name: string) => {
    if (!process.env.DEMO_SHOTS) return
    await page.waitForTimeout(900)
    await page.screenshot({ path: `docs/demo-fallback/${name}.png` })
  }
  const owner = page.getByRole('button', { name: 'Owner' })
  const dashboard = page.getByRole('heading', { name: 'Dashboard' })

  // Before the meeting: reset
  await page.goto('/login')
  await owner.click()
  await expect(dashboard).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Reset demo data' }).first().click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reset' }).click()
  await expect(owner).toBeVisible({ timeout: 60_000 })

  // 1 and 2
  await owner.click()
  await expect(dashboard).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('Expiring within 30 days')).toBeVisible()
  await shot('1-dashboard')

  // 3
  await goTo(page, 'New load')
  await page.getByRole('button', { name: 'Printed order slip' }).click()
  await expect(page.getByText('Sample reading')).toBeVisible()
  await expect(page.getByLabel('Price per load ($) *')).toHaveValue('325')
  await shot('2-slip-review')
  await page.getByRole('button', { name: 'Confirm and create load' }).click()
  const number = (await page.getByText(/Load L-\d+ created/).innerText()).match(/L-\d+/)![0]

  // 4
  const card = page.getByTestId(`card-${number}`)
  await drag(page, page.getByTestId('resource-Avery Testwell'), card)
  await expect(card).toContainText('Avery Testwell')
  await page.getByRole('tab', { name: 'Trucks' }).click()
  await drag(page, page.getByTestId('resource-T-101'), card)
  await expect(page.getByTestId('column-assigned').getByTestId(`card-${number}`)).toContainText('T-101')
  await shot('3-assigned')

  // 5
  await card.getByRole('button', { name: 'Start' }).click()
  await card.getByRole('button', { name: 'Complete' }).click()
  await expect(page.getByTestId('column-completed').getByTestId(`card-${number}`)).toBeVisible()

  // 6
  await goTo(page, 'Invoicing')
  await page.getByRole('button', { name: /Maple Sample Excavating/ }).click()
  await page.getByLabel('Select all loads').uncheck()
  await page.getByLabel(`Include ${number}`).check()
  await expect(page.getByTestId('invoice-total')).toHaveText('$1,101.75')
  await page.getByRole('button', { name: 'Generate invoice' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Generate invoice' }).click()
  await expect(page.getByRole('heading', { name: /Invoice INV-/ })).toBeVisible()
  await shot('4-invoice')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PDF' }).click()
  await download

  // 7 and 8
  await page.getByRole('button', { name: 'Record cheque' }).click()
  await page.getByLabel('Cheque number *').fill('10045')
  await page.getByRole('button', { name: 'Record payment' }).click()
  await expect(page.getByTestId('invoice-balance')).toHaveText('$0.00')
  await shot('5-paid')
  await page.getByRole('link', { name: new RegExp(number) }).click()
  await expect(page.getByText('Payment received').first()).toBeVisible()
  await shot('6-history')

  expect(outside, 'requests leaving this machine').toEqual([])
})
