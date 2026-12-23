import { expect, test } from '@playwright/test'
import { expectAdminSignIn, signInAdmin } from './support/auth'

const ADMIN_URL = 'http://127.0.0.1:5175'

test.describe('Admin Portal', () => {
  test('admin signs in, searches reservations, inspects immutable audit log, verifies RBAC probes, and logs out', async ({ page }) => {
    await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded' })

    await signInAdmin(page, 'admin-001')

    await expect(page.getByRole('heading', { level: 1, name: 'Hỗ trợ đặt bàn' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Tra cứu hỗ trợ' })).toBeVisible()
    const sidebar = page.getByRole('complementary', { name: 'Điều hướng trang quản trị' })
    const adminName = sidebar.locator('.av2-user-text b')
    await expect(adminName).toHaveText('Quản trị viên DineVina')
    await expect(adminName).toHaveAttribute('title', 'Quản trị viên DineVina (seed-admin-001)')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(adminName).toHaveText('Quản trị viên DineVina')

    // Admin console navigation must not expose Partner Portal links
    for (const tab of ['Hỗ trợ đặt bàn', 'Yêu cầu tiệc', 'Duyệt nhà hàng', 'Duyệt khuyến mãi']) {
      await expect(sidebar.getByRole('tab', { name: tab })).toBeVisible()
    }
    await expect(page.getByRole('link', { name: 'Cổng đối tác' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Đối tác', exact: true })).toHaveCount(0)

    // Search for seeded F5 reservation and inspect immutable audit timeline
    await page.getByLabel('Tìm theo mã đơn, mã khách hàng hoặc tên khách').fill('DV-F50003')
    await page.getByRole('button', { name: 'Tra cứu' }).click()
    const targetRow = page.getByRole('row', { name: /DV-F50003/ })
    await expect(targetRow).toBeVisible()
    await targetRow.getByRole('button', { name: 'Xem nhật ký DV-F50003' }).click()

    await expect(page.getByRole('heading', { name: 'Đơn DV-F50003' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Lịch sử trạng thái' })).toBeVisible()
    await expect(page.getByRole('list', { name: /Lịch sử trạng thái bất biến/ })).toBeVisible()

    // Verify Admin RBAC probes
    await page.getByText('Kiểm tra phân quyền nâng cao').click()
    await page.getByRole('button', { name: 'Thử gọi Partner API (403)' }).click()
    await expect(page.locator('.staff-probe-result')).toContainText('HTTP 403')

    await page.getByRole('button', { name: 'Thử không có Header xác thực (401)' }).click()
    await expect(page.locator('.staff-probe-result')).toContainText('HTTP 401')

    // Sign out clears session token and returns to admin login screen
    await page.getByRole('button', { name: 'Đăng xuất' }).click()
    await expectAdminSignIn(page)
    const tokenAfterLogout = await page.evaluate(() => window.sessionStorage.getItem('dinevina:access-token'))
    expect(tokenAfterLogout).toBeNull()
  })
})
