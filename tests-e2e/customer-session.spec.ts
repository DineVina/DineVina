import { expect, test } from '@playwright/test'

test('network failure does not create a fake customer login', async ({ page }) => {
  await page.route('**/api/auth/session', async (route) => {
    if (route.request().method() === 'POST') await route.abort('failed')
    else await route.continue()
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'DineVina Passport' })
  await modal.getByLabel('Email', { exact: true }).fill('offline@example.test')
  await modal.getByRole('button', { name: 'Đăng nhập bản demo' }).click()
  await expect(modal.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lịch của tôi' })).toHaveCount(0)
})
