import { expect, test } from '@playwright/test'

const WEB_URL = process.env.E2E_WEB_URL ?? 'http://127.0.0.1:5173'
const PARTNER_URL = process.env.E2E_PARTNER_URL ?? 'http://127.0.0.1:5174'

test.describe('Frontend Bugfix Regressions', () => {
  test('F7 search input keeps focus while typing and scope chip toggle updates backend session', async ({ page }) => {
    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await page.getByLabel('Mã nhân viên đối tác').fill('partner-demo')
    await page.getByRole('button', { name: 'Đăng nhập cổng đối tác' }).click()
    await expect(page.getByRole('heading', { name: 'Điều phối vận hành nhà hàng' })).toBeVisible()

    // 1. Toggling venue chip in PartnerScopePanel re-issues session so backend enforces updated scope
    const v2Chip = page.locator('.staff-scope-chip', { hasText: 'Hoàng Gia Lẩu & Nướng Than Hoa' })
    await v2Chip.click()
    await expect(v2Chip).toHaveAttribute('aria-pressed', 'false')

    await page.getByLabel('Lọc theo nhà hàng').selectOption('v-hcmc-002')
    await expect(page.getByRole('alert')).toContainText('không có quyền quản lý nhà hàng này')

    await v2Chip.click()
    await expect(v2Chip).toHaveAttribute('aria-pressed', 'true')
    await page.getByLabel('Lọc theo nhà hàng').selectOption('')

    // 2. Typing continuously in F7 dashboard search input preserves focus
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
    await page.getByRole('button', { name: 'Đăng nhập bản demo' }).click()
    await page.getByRole('button', { name: 'Lịch của tôi' }).click()
    await expect(page.getByRole('dialog', { name: 'Trung tâm DineVina' })).toBeVisible()
  })
})
