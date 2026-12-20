import { expect, test } from '@playwright/test'
import { SEED_CUSTOMER_EMAIL, signInCustomer } from './support/auth'

test('customer session survives reload and can be signed out', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await signInCustomer(page, SEED_CUSTOMER_EMAIL)
  await expect(page.getByRole('button', { name: /Minh Anh/i })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: /Minh Anh/i })).toBeVisible()
  await page.getByRole('button', { name: /Minh Anh/i }).click()
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible()
})

test('login network failure does not create a fake customer session', async ({ page }) => {
  await page.route('**/api/auth/login', (route) => route.abort('failed'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await signInCustomer(page, SEED_CUSTOMER_EMAIL)
  await expect(page.getByRole('button', { name: 'Lịch của tôi' })).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: /Tài khoản DineVina/ })).toBeVisible()
})
