import { DEMO_PASSWORDS } from '../../src/config/demo'
import { expect, goTo, signIn, test } from './helpers'

test('protected routes, wrong password, sign in and sign out', async ({ page }) => {
  await page.goto('/invoicing')
  await expect(page).toHaveURL(/\/login/)
  await page.getByLabel('Email').fill('superadmin@example.com')
  await page.getByLabel('Password').fill('not-the-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.', { timeout: 60_000 })
  await page.getByLabel('Password').fill(DEMO_PASSWORDS.superAdmin)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/invoicing/)
  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login/)
  await page.goto('/dispatch')
  await expect(page).toHaveURL(/\/login/)
})

test('password reset request and new password', async ({ page }) => {
  await page.goto('/forgot-password')
  await page.getByLabel('Email').fill('admin@example.com')
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByRole('status')).toContainText('reset link is on its way', { timeout: 60_000 })
  await page.getByRole('link', { name: 'Open the reset page' }).click()
  await page.getByLabel('New password').fill('brand-new-password')
  await page.getByLabel('Confirm password').fill('brand-new-password')
  await page.getByRole('button', { name: 'Update password' }).click()
  await page.getByLabel('Email').fill('admin@example.com')
  await page.getByLabel('Password').fill('brand-new-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
})

test('super admin creates an admin and promotes a driver', async ({ page }) => {
  await signIn(page)
  await goTo(page, 'Settings')
  await page.getByRole('tab', { name: 'Users and roles' }).click()
  await page.getByRole('button', { name: 'Add user' }).click()
  await page.getByLabel('Full name *').fill('New Dispatcher')
  await page.getByLabel('Email *').fill('new.dispatcher@example.com')
  await page.getByLabel('Temporary password *').fill('temporary-pass-1')
  await page.getByRole('button', { name: 'Create user' }).click()
  await expect(page.getByRole('row', { name: /new\.dispatcher@example\.com/ })).toBeVisible()

  await page.getByRole('button', { name: 'Promote a driver' }).click()
  await page.getByLabel('Driver *').selectOption({ label: 'Jordan Sample' })
  await page.getByLabel('Email *').fill('jordan@example.com')
  await page.getByLabel('Temporary password *').fill('temporary-pass-2')
  await page.getByRole('button', { name: 'Create admin login' }).click()
  await expect(page.getByRole('row', { name: /jordan@example\.com/ })).toContainText('Active')

  // The last super admin cannot demote themself
  await page.getByLabel('Role for superadmin@example.com').selectOption('admin')
  await page.getByRole('button', { name: 'Change role' }).click()
  await expect(page.getByText(/last super admin/)).toBeVisible()
  await expect(page.getByLabel('Role for superadmin@example.com')).toHaveValue('super_admin')
})

test('an admin has no user management', async ({ page }) => {
  await signIn(page, 'admin')
  await goTo(page, 'Settings')
  await expect(page.getByRole('tab', { name: 'Company' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Users and roles' })).toHaveCount(0)
})

test('a driver login gets no office screens', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill('driver@example.com')
  await page.getByLabel('Password').fill(DEMO_PASSWORDS.driver)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByText('Driver access is coming with the mobile app')).toBeVisible({ timeout: 60_000 })
  await page.goto('/invoicing')
  await expect(page.getByText('Driver access is coming with the mobile app')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
})
