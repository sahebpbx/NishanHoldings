import { expect, goTo, signIn, test, toronto } from './helpers'

test('dashboard today view and a date range with future loads', async ({ page }) => {
  await signIn(page)
  await expect(page.getByTestId('today-unassigned')).toHaveText('3')
  await expect(page.getByTestId('today-wip')).toHaveText('2')
  await page.getByLabel('Date range').selectOption('next14')
  await expect(page.getByRole('row', { name: /Assigned|Unassigned/ }).first()).toBeVisible()
  await page.getByLabel('Date range').selectOption('custom')
  await page.getByLabel('From date').fill(toronto(30))
  await page.getByLabel('To date').fill(toronto(40))
  await expect(page.getByText('No completed loads in this range')).toBeVisible()
  await expect(page.getByText('Nothing to show')).toBeVisible()
})

test('every route survives a refresh', async ({ page }) => {
  await signIn(page)
  for (const name of ['Dashboard', 'Dispatch', 'New load', 'Invoicing', 'Driver pay', 'Reports', 'Fleet', 'Drivers', 'Clients', 'Vendors', 'Settings']) {
    await goTo(page, name)
    await expect(page.locator('main h1')).toHaveText(name)
    await page.reload()
    await expect(page.locator('main h1')).toHaveText(name)
  }
  await goTo(page, 'Drivers')
  await page.getByRole('cell', { name: 'Morgan Demo' }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Morgan Demo' })).toBeVisible()
  await page.goto('/nowhere')
  await expect(page.getByText('Page not found')).toBeVisible()
})

test('reports export CSV', async ({ page }) => {
  await signIn(page)
  await goTo(page, 'Reports')
  for (const tab of ['Loads', 'Revenue', 'By client', 'By driver', 'By truck']) {
    await page.getByRole('tab', { name: tab }).click()
    await expect(page.getByRole('row').nth(1)).toBeVisible()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export CSV' }).click()
    expect((await download).suggestedFilename()).toMatch(/\.csv$/)
  }
})

for (const [label, width] of [['tablet', 768], ['phone', 390]] as const) {
  test(`no sideways page scrolling at ${label} width`, async ({ page }) => {
    await signIn(page)
    await page.setViewportSize({ width, height: 900 })
    for (const name of ['Dashboard', 'Dispatch', 'New load', 'Invoicing', 'Driver pay', 'Reports', 'Fleet', 'Drivers', 'Clients', 'Vendors', 'Settings']) {
      await page.getByRole('button', { name: 'Open menu' }).click()
      await goTo(page, name)
      await expect(page.locator('main h1')).toHaveText(name)
      await page.waitForTimeout(300)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect.soft(overflow, `${name} overflows`).toBeLessThanOrEqual(0)
    }
  })
}

test('a slow network still ends in a working screen', async ({ page }) => {
  await page.route('**/assets/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600))
    await route.continue()
  })
  await signIn(page)
  await goTo(page, 'Reports')
  await expect(page.getByRole('row').nth(1)).toBeVisible()
})
