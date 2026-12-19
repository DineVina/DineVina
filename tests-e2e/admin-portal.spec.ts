import { expect, test } from '@playwright/test'

const ADMIN_URL = 'http://127.0.0.1:5175'

test.describe('Admin Portal', () => {
  test('admin signs in, searches reservations, inspects immutable audit log, verifies RBAC probes, and logs out', async ({ page }) => {
    await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded' })

    await expect(page.getByRole('heading', { name: 'Đăng nhập Cổng quản trị' })).toBeVisible()
    await page.getByLabel('Mã quản trị viên').fill('admin-001')
    await page.getByRole('button', { name: 'Đăng nhập cổng quản trị' }).click()

    await expect(page.getByRole('heading', { name: 'Kiểm duyệt nền tảng' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Tra cứu & lịch sử đặt bàn toàn hệ thống' })).toBeVisible()

    // Search for seeded F5 reservation and inspect immutable audit timeline
    await page.getByLabel('Tìm theo mã đơn, mã khách hàng hoặc tên khách').fill('DV-F50003')
    await page.getByRole('button', { name: 'Tra cứu' }).click()
    const targetCard = page.locator('article.staff-reservation-card', { hasText: 'DV-F50003' })
    await expect(targetCard).toBeVisible()
    await targetCard.getByRole('button', { name: 'Xem nhật ký' }).click()

    await expect(page.getByRole('heading', { name: 'Đơn DV-F50003' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /Lịch sử trạng thái bất biến/ })).toBeVisible()

    // Verify Admin RBAC probes
    await page.getByText('Kiểm tra phân quyền nâng cao').click()
    await page.getByRole('button', { name: 'Thử bằng quyền Đối tác (403)' }).click()
    await expect(page.locator('.staff-probe-result')).toContainText('HTTP 403')

    await page.getByRole('button', { name: 'Thử không có Header xác thực (401)' }).click()
    await expect(page.locator('.staff-probe-result')).toContainText('HTTP 401')

    // Sign out clears session token and returns to admin login screen
    await page.getByRole('button', { name: 'Đăng xuất' }).click()
    await expect(page.getByRole('heading', { name: 'Đăng nhập Cổng quản trị' })).toBeVisible()
    const tokenAfterLogout = await page.evaluate(() => window.sessionStorage.getItem('dinevina:access-token'))
    expect(tokenAfterLogout).toBeNull()
  })
})
