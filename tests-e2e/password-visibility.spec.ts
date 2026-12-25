import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const portals = [
  { name: 'khách hàng', url: 'http://127.0.0.1:5173/login/user' },
  { name: 'đối tác', url: 'http://127.0.0.1:5174' },
  { name: 'quản trị', url: 'http://127.0.0.1:5175' },
]

async function expectToggleWorks(page: Page) {
  const input = page.getByLabel('Mật khẩu', { exact: true })
  await input.fill('Secret123')
  await expect(input).toHaveAttribute('type', 'password')

  await page.getByRole('button', { name: 'Hiện mật khẩu' }).click()
  await expect(input).toHaveAttribute('type', 'text')
  await expect(input).toHaveValue('Secret123')
  const hide = page.getByRole('button', { name: 'Ẩn mật khẩu' })
  await expect(hide).toHaveAttribute('aria-pressed', 'true')

  await hide.press('Enter')
  await expect(input).toHaveAttribute('type', 'password')
  await expect(input).toHaveValue('Secret123')
}

test.describe('ẩn/hiện mật khẩu (#179)', () => {
  for (const portal of portals) {
    test(`cổng ${portal.name} có nút con mắt ở ô mật khẩu đăng nhập`, async ({ page }) => {
      await page.goto(portal.url, { waitUntil: 'domcontentloaded' })
      await expectToggleWorks(page)
    })
  }

  test('mỗi ô mật khẩu khi đăng ký có trạng thái riêng', async ({ page }) => {
    await page.goto('/login/user')
    await page.getByRole('button', { name: 'Đăng ký', exact: true }).click()
    const password = page.getByLabel('Mật khẩu', { exact: true })
    const confirm = page.getByLabel('Nhập lại mật khẩu', { exact: true })
    await page.getByRole('button', { name: 'Hiện mật khẩu' }).first().click()
    await expect(password).toHaveAttribute('type', 'text')
    await expect(confirm).toHaveAttribute('type', 'password')
  })
})
