import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, goTo, signIn, test } from './helpers'

const scan = async (page: Page, where: string) => {
  await page.waitForTimeout(400) // let entry animations finish, so colours are final
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect.soft(results.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')} (${v.nodes.length})`), where).toEqual([])
}

for (const theme of ['light', 'dark'] as const) {
  test(`no WCAG AA violations in ${theme} theme`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.addInitScript((t) => localStorage.setItem('haul.theme', t), theme)
    await page.goto('/login')
    await scan(page, 'login')
    await signIn(page)
    for (const name of ['Dashboard', 'Dispatch', 'New load', 'Invoicing', 'Driver pay', 'Reports', 'Fleet', 'Drivers', 'Clients', 'Vendors', 'Settings']) {
      await goTo(page, name)
      await expect(page.locator('main h1')).toHaveText(name)
      await scan(page, name)
    }
    await goTo(page, 'New load')
    await page.getByRole('button', { name: 'Handwritten load ticket' }).click()
    await expect(page.getByText('Sample reading')).toBeVisible()
    await scan(page, 'slip review')
    await goTo(page, 'Fleet')
    await page.getByRole('button', { name: 'Add truck' }).click()
    await scan(page, 'side sheet')
  })
}

test('dispatch works from the keyboard', async ({ page }) => {
  await signIn(page)
  await goTo(page, 'Dispatch')
  const card = page.getByTestId('column-unassigned').locator('article').first()
  await card.getByRole('button', { name: 'Assign' }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('dialog').getByLabel('Driver').focus()
  await page.getByRole('dialog').getByLabel('Driver').selectOption({ label: 'Avery Testwell' })
  await page.getByRole('dialog').getByLabel('Truck').selectOption({ label: 'T-104 · Tractor' })
  const assigned = page.getByTestId('column-assigned').locator('article').filter({ hasText: 'Avery Testwell' })
  await expect(assigned).toBeVisible()
  await assigned.getByRole('button', { name: 'Start' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('column-wip').locator('article').filter({ hasText: 'Avery Testwell' })).toBeVisible()
})
