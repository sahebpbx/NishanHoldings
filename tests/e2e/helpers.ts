import { expect, test as base, type Page } from '@playwright/test'
import { DEMO_PASSWORDS } from '../../src/config/demo'

/** Every test fails on console errors, page errors or failed requests */
export const test = base.extend<{ problems: string[] }>({
  problems: [async ({ page }, use) => {
    const problems: string[] = []
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
    page.on('pageerror', (e) => problems.push(e.message))
    page.on('requestfailed', (r) => !r.url().startsWith('blob:') && problems.push(`request failed: ${r.url()}`))
    await use(problems)
    expect(problems, 'browser console and network').toEqual([])
  }, { auto: true }],
})
export { expect }

export const toronto = (offset = 0) => {
  const d = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date())}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + offset)
  return d.toISOString().slice(0, 10)
}

export async function signIn(page: Page, who: 'superAdmin' | 'admin' = 'superAdmin') {
  await page.goto('/login')
  await page.getByLabel('Email').fill(who === 'superAdmin' ? 'superadmin@example.com' : 'admin@example.com')
  await page.getByLabel('Password').fill(DEMO_PASSWORDS[who])
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({ timeout: 60_000 })
}

/** In-app navigation, so the local database is not reopened */
export async function goTo(page: Page, name: string) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true }).click()
}

export async function drag(page: Page, from: ReturnType<Page['locator']>, to: ReturnType<Page['locator']>) {
  await from.scrollIntoViewIfNeeded()
  const a = (await from.boundingBox())!
  const b = (await to.boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + Math.min(a.height / 2, 20))
  await page.mouse.down()
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + 30, { steps: 3 })
  // Aim inside the part of the target that is on screen
  const height = page.viewportSize()!.height
  const top = Math.max(b.y, 70)
  const bottom = Math.min(b.y + b.height, height - 20)
  await page.mouse.move(b.x + b.width / 2, Math.min(top + 60, (top + bottom) / 2), { steps: 12 })
  await page.mouse.up()
  // The drag library ignores a new grab for 50 ms after a drop, and the card animates into
  // place. A person cannot grab that fast; the test must not either.
  await page.waitForTimeout(300)
}

export async function createLoad(page: Page, opts: { client: string; quantity: string; pickup: string; delivery: string; price?: string }) {
  await goTo(page, 'New load')
  await page.getByRole('button', { name: 'Enter manually' }).click()
  await page.getByLabel('Client *').selectOption({ label: opts.client })
  await page.getByLabel('Pickup location *').fill('Test pit')
  await page.getByLabel('Destination *').fill('Test site')
  await page.getByLabel('Scheduled pickup *').fill(opts.pickup)
  await page.getByLabel('Scheduled delivery *').fill(opts.delivery)
  await page.getByLabel('Number of loads *').fill(opts.quantity)
  if (opts.price) await page.getByLabel('Price per load ($) *').fill(opts.price)
  await page.getByRole('button', { name: 'Create load' }).click()
  const toast = page.getByText(/Load L-\d+ created/)
  await expect(toast).toBeVisible()
  return (await toast.innerText()).match(/L-\d+/)![0]
}
