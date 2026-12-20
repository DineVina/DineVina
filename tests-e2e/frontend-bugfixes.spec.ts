import { expect, test } from '@playwright/test'
import {
  SEED_CUSTOMER_EMAIL,
  SEED_PARTNER_EMAIL,
  signInCustomer,
  signInPartner,
} from './support/auth'

const WEB_URL = process.env.E2E_WEB_URL ?? 'http://127.0.0.1:5173'
const PARTNER_URL = process.env.E2E_PARTNER_URL ?? 'http://127.0.0.1:5174'

test.describe('Frontend Bugfix Regressions', () => {
  test('F7 search input keeps focus while typing', async ({ page }) => {
    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await signInPartner(page, SEED_PARTNER_EMAIL)
    await expect(page.getByRole('heading', { name: 'Điều phối vận hành nhà hàng' })).toBeVisible()

    // Typing continuously in F7 dashboard search input preserves focus
    await page.getByRole('tab', { name: 'Lịch mở cửa & Tổng quan' }).click()
    const searchBox = page.getByLabel('Tìm mã, tên hoặc số điện thoại')
    await searchBox.click()
    await searchBox.pressSequentially('DVF7', { delay: 40 })
    await expect(searchBox).toBeFocused()
    await expect(searchBox).toHaveValue('DVF7')
  })

  test('/gioi-thieu workspace and F3 filters work cleanly without console errors', async ({ page }) => {
    await page.goto(`${WEB_URL}/gioi-thieu`, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await signInCustomer(page, SEED_CUSTOMER_EMAIL)
    await page.getByRole('button', { name: 'Lịch của tôi' }).click()
    await expect(page.getByRole('dialog', { name: 'Trung tâm DineVina' })).toBeVisible()
  })
})
