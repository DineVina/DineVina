import { expect, test } from '@playwright/test'

const WEB_URL = 'http://127.0.0.1:5173'

test.describe('F1 reset password from e-mailed link', () => {
  test('rejects a mismatched confirmation, and rejects invalid/unknown reset tokens', async ({ page }) => {
    await page.goto(`${WEB_URL}/dat-lai-mat-khau?token=invalid-token`, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: 'Đặt mật khẩu mới' })).toBeVisible()

    await page.getByLabel('Mật khẩu mới', { exact: true }).fill('Matkhau2026')
    await page.getByLabel('Nhập lại mật khẩu mới').fill('Matkhau2025')
    await page.getByRole('button', { name: 'Lưu mật khẩu mới' }).click()
    await expect(page.getByText('Mật khẩu nhập lại chưa khớp.')).toBeVisible()

    await page.getByLabel('Nhập lại mật khẩu mới').fill('Matkhau2026')
    await page.getByRole('button', { name: 'Lưu mật khẩu mới' }).click()
    await expect(page.getByRole('heading', { name: 'Liên kết đã hết hạn' })).toBeVisible()
  })

  test('a link without a token offers to send a new one', async ({ page }) => {
    await page.goto(`${WEB_URL}/dat-lai-mat-khau`, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: 'Liên kết đã hết hạn' })).toBeVisible()
    await page.getByLabel('Email', { exact: true }).fill('minhanh@dinevina.vn')
    await page.getByRole('button', { name: 'Gửi lại liên kết' }).click()
    await expect(page.getByRole('status')).toContainText('Đã gửi liên kết đến minhanh@dinevina.vn')
  })
})
