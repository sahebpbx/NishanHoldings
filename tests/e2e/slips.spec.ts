import { expect, goTo, signIn, test } from './helpers'

for (const kind of ['printed', 'handwritten'] as const) {
  test(`${kind} sample slip: upload, correct, save, reopen and view the original`, async ({ page }) => {
    await signIn(page)
    await goTo(page, 'New load')
    await page.getByTestId('slip-input').setInputFiles(`samples/sample-${kind}-slip.png`)
    await expect(page.getByText('Sample reading')).toBeVisible()
    if (kind === 'handwritten') {
      // Unreadable or doubtful fields are flagged, and the abbreviated client is only suggested
      await expect(page.locator('[data-warn]').first()).toBeVisible()
      await expect(page.getByLabel('Client *')).toHaveValue('')
      await page.getByRole('button', { name: 'Placeholder Paving Co.' }).click()
      await expect(page.getByLabel('Price per load ($) *')).toHaveValue('290')
      await expect(page.getByLabel('Truck', { exact: true })).not.toHaveValue('')
    } else {
      await expect(page.getByLabel('Price per load ($) *')).toHaveValue('325')
      await expect(page.getByLabel('Driver', { exact: true })).toHaveValue('')
    }
    await page.getByLabel('Material').fill('Corrected material')
    await page.getByRole('button', { name: 'Confirm and create load' }).click()
    const number = (await page.getByText(/Load L-\d+ created/).innerText()).match(/L-\d+/)![0]
    await page.getByTestId(`card-${number}`).getByRole('link', { name: number }).click()
    await expect(page.getByText('Corrected material')).toBeVisible()
    await expect(page.getByRole('img', { name: /Original slip/ })).toBeVisible()
    await expect(page.getByText('Sample reading')).toBeVisible()
    await page.reload()
    await expect(page.getByRole('img', { name: /Original slip/ })).toBeVisible()
  })
}

test('bad files and an unreadable upload still allow manual entry', async ({ page }) => {
  await signIn(page)
  await goTo(page, 'New load')
  const input = page.getByTestId('slip-input')
  await input.setInputFiles({ name: 'photo.heic', mimeType: 'image/heic', buffer: Buffer.from('x') })
  await expect(page.getByText(/HEIC photos are not supported/)).toBeVisible()
  await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') })
  await expect(page.getByText('Use a JPG, PNG, WebP or PDF file.')).toBeVisible()
  await input.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') })
  await expect(page.getByRole('alert')).toContainText('could not be opened')
  await page.getByRole('button', { name: 'Start over' }).click()

  // A real upload that is not a bundled sample never gets canned data
  await input.setInputFiles({ name: 'mine.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') })
  await expect(page.getByRole('alert')).toContainText('could not be read')
  await expect(page.getByText('Sample reading')).toHaveCount(0)
  await expect(page.getByLabel('Client slip number')).toHaveValue('')
  await page.getByLabel('Client *').selectOption({ label: 'Testfield Civil Group' })
  await page.getByLabel('Pickup location *').fill('A')
  await page.getByLabel('Destination *').fill('B')
  await page.getByLabel('Scheduled pickup *').fill('2031-05-05T09:00')
  await page.getByRole('button', { name: 'Create load' }).dblclick()
  await expect(page.getByText(/Load L-\d+ created/)).toHaveCount(1)
  await expect(page.locator('[data-testid^="card-"]')).toHaveCount(1)
})

test('a reading service failure keeps the original and offers manual entry', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('haul.simulateReadingFailure', '1'))
  await signIn(page)
  await goTo(page, 'New load')
  // Even a bundled sample must not be answered with canned data when the service fails
  await page.getByTestId('slip-input').setInputFiles('samples/sample-printed-slip.png')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByText('Sample reading')).toHaveCount(0)
  await expect(page.getByLabel('Client slip number')).toHaveValue('')
  await expect(page.getByRole('img', { name: /slip/i })).toBeVisible()
})
