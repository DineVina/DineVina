import { expect, test } from '@playwright/test'
import { signInCustomer } from './support/auth'

const TO_DARK = 'Chuyển sang chế độ tối'
const TO_LIGHT = 'Chuyển sang chế độ sáng'

test.describe('Nút chuyển chế độ sáng/tối (#230)', () => {
  test('đổi giao diện bằng bàn phím, ghi nhớ khi tải lại và khi sang trang khác', async ({ page }) => {
    await page.goto('/')
    const html = page.locator('html')
    await expect(html).toHaveAttribute('data-theme', 'light')
    const lightBackground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)

    await page.getByRole('button', { name: TO_DARK }).press('Enter')
    await expect(html).toHaveAttribute('data-theme', 'dark')
    await expect(page.getByRole('button', { name: TO_LIGHT })).toBeFocused()
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(lightBackground)

    await page.reload()
    await expect(html).toHaveAttribute('data-theme', 'dark')
    await page.goto('/gioi-thieu')
    await expect(html).toHaveAttribute('data-theme', 'dark')

    await page.getByRole('button', { name: TO_LIGHT }).click()
    await expect(html).toHaveAttribute('data-theme', 'light')
    await page.reload()
    await expect(page.getByRole('button', { name: TO_DARK })).toBeVisible()
  })

  test('chưa chọn thì theo thiết bị, đã chọn thì giữ lựa chọn của khách', async ({ page }) => {
    const html = page.locator('html')
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/')
    await expect(page.getByRole('button', { name: TO_LIGHT })).toBeVisible()
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(html).toHaveAttribute('data-theme', 'light')

    await page.getByRole('button', { name: TO_DARK }).click()
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(html).toHaveAttribute('data-theme', 'dark')
  })

  test('nút vẫn hiện và không làm tràn ngang trên điện thoại khi đã đăng nhập', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await signInCustomer(page, 'minhanh@dinevina.vn')
    await expect(page.getByRole('button', { name: 'Lịch của tôi' })).toBeVisible()
    for (const width of [320, 375, 430, 768]) {
      await page.setViewportSize({ width, height: 812 })
      await expect(page.getByRole('button', { name: TO_DARK })).toBeInViewport({ ratio: 1 })
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
  })
})
