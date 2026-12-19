import { expect, test } from '@playwright/test'

const ADMIN_URL = 'http://127.0.0.1:5175'

test.describe('Admin Portal', () => {
  test('admin signs in on dedicated portal, inspects audit log, and verifies RBAC probes', async ({ page }) => {
    await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded' })

    await expect(page.getByRole('heading', { name: 'Đăng nhập Cổng quản trị' })).toBeVisible()
    await page.getByLabel('Mã quản trị viên').fill('admin-001')
    await page.getByRole('button', { name: 'Đăng nhập cổng quản trị' }).click()

    await expect(page.getByRole('heading', { name: 'Kiểm duyệt nền tảng' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Tra cứu & lịch sử đặt bàn toàn hệ thống' })).toBeVisible()

    const firstAuditBtn = page.getByRole('button', { name: 'Xem nhật ký' }).first()
    await expect(firstAuditBtn).toBeVisible()
    await firstAuditBtn.click()
    await expect(page.getByRole('heading', { name: /Đơn DV/ })).toBeVisible()

    await page.getByText('Kiểm tra phân quyền nâng cao').click()
    await page.getByRole('button', { name: 'Thử bằng quyền Đối tác (403)' }).click()
    await expect(page.getByRole('status')).toContainText('HTTP 403')

    await page.getByRole('button', { name: 'Thử không có Header xác thực (401)' }).click()
    await expect(page.getByRole('status')).toContainText('HTTP 401')
  })
})
