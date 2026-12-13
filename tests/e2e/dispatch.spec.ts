import { drag, expect, goTo, signIn, test } from './helpers'

test('assign by drag and drop, move through statuses and undo', async ({ page }) => {
  await signIn(page)
  await goTo(page, 'Dispatch')
  const card = page.getByTestId('column-unassigned').locator('article').last()
  const id = (await card.getAttribute('data-testid'))!
  const load = page.getByTestId(id)

  await drag(page, page.getByTestId('resource-Avery Testwell'), load)
  await expect(load).toContainText('Avery Testwell')
  await page.getByRole('tab', { name: 'Trucks' }).click()
  await drag(page, page.getByTestId('resource-T-104'), load)
  await expect(page.getByTestId('column-assigned').getByTestId(id)).toContainText('T-104')

  // A card cannot skip a step
  await drag(page, load, page.getByTestId('column-completed'))
  await expect(page.getByText('A load cannot jump from Assigned to Completed.')).toBeVisible()

  await drag(page, load, page.getByTestId('column-wip'))
  await expect(page.getByTestId('column-wip').getByTestId(id)).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).first().click()
  await expect(page.getByTestId('column-assigned').getByTestId(id)).toBeVisible()
  await load.getByRole('button', { name: 'Start' }).click()
  await load.getByRole('button', { name: 'Complete' }).click()
  await expect(page.getByTestId('column-completed').getByTestId(id)).toBeVisible()
})

test('dropdown assignment with double-booking and overweight warnings', async ({ page }) => {
  await signIn(page)
  await goTo(page, 'Dispatch')
  const load = page.getByTestId('column-unassigned').locator('article').filter({ hasText: '2:00 p.m.' })
  await load.getByRole('button', { name: 'Assign' }).click()
  // Jamie Fictive is booked from 1 to 3 p.m.
  await page.getByRole('dialog').getByLabel('Driver').selectOption({ label: 'Jamie Fictive' })
  await expect(page.getByText('That driver is already booked for an overlapping time.')).toBeVisible()
  await expect(load).not.toContainText('Jamie Fictive')
  await page.getByRole('dialog').getByLabel('Truck').selectOption({ label: 'T-103 · Tandem dump' })
  await expect(page.getByText(/over the 13 t limit of T-103/).first()).toBeVisible()
  await expect(load).toContainText('over the 13 t limit')
})

test('list view search and command palette', async ({ page }) => {
  await signIn(page)
  await goTo(page, 'Dispatch')
  await page.getByRole('tab', { name: 'List' }).click()
  await page.getByLabel('Search loads').fill('Testfield')
  await expect(page.getByRole('row').nth(1)).toContainText('Testfield')
  await page.keyboard.press('ControlOrMeta+k')
  await page.getByPlaceholder(/Type a load number/).fill('L-1005')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Load L-1005' })).toBeVisible()
})

test('two picks in quick succession are both kept, and survive an immediate reload', async ({ page }) => {
  await signIn(page)
  await goTo(page, 'Dispatch')
  const card = page.getByTestId('column-unassigned').locator('article').first()
  const id = (await card.getAttribute('data-testid'))!
  await card.getByRole('button', { name: 'Assign' }).click()
  await page.getByRole('dialog').getByLabel('Driver').selectOption({ label: 'Avery Testwell' })
  await page.getByRole('dialog').getByLabel('Truck').selectOption({ label: 'T-104 · Tractor' })
  const assigned = page.getByTestId('column-assigned').getByTestId(id)
  await expect(assigned).toContainText('Avery Testwell')
  await expect(assigned).toContainText('T-104')
  await page.reload()
  await expect(assigned).toContainText('Avery Testwell')
})
