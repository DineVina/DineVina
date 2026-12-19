import { expect, test } from '@playwright/test'

test.describe('F4 Menu Management & Customer Viewing', () => {
  test('partner creates, toggles availability, and deletes dish with immediate F3 visibility', async ({
    page,
  }) => {
    const dishName = `Món E2E F4 ${Date.now()}`

    await page.goto('/')
    await page.getByRole('button', { name: 'Đăng nhập' }).click()
    await page.getByLabel('Trải nghiệm với vai trò').selectOption('partner')
    await page.getByRole('button', { name: 'Đăng nhập bản demo' }).click()

    await page.getByRole('button', { name: 'Lịch của tôi' }).click()
    await page.getByRole('tab', { name: 'Quản lý menu' }).click()
    await expect(page.getByRole('heading', { name: 'Quản lý thực đơn nhà hàng' })).toBeVisible()

    // Create new signature dish
    await page.getByRole('button', { name: '+ Thêm món mới' }).click()
    const form = page.locator('.partner-menu-form')
    await form.locator('select').selectOption('Món lẩu')
    await form.getByLabel('Tên món').fill(dishName)
    await form.getByLabel('Giá niêm yết (VNĐ)').fill('299000')
    await form.getByLabel('Mô tả món ăn').fill('Nước lẩu thanh ngọt dùng thử E2E')
    await form.getByLabel('Món đặc trưng').check()
    await form.getByRole('button', { name: 'Thêm vào thực đơn' }).click()

    await expect(page.getByRole('heading', { name: dishName })).toBeVisible()

    // Reload page and confirm DB persistence
    await page.reload()
    await page.getByRole('button', { name: 'Đăng nhập' }).click()
    await page.getByLabel('Trải nghiệm với vai trò').selectOption('partner')
    await page.getByRole('button', { name: 'Đăng nhập bản demo' }).click()
    await page.getByRole('button', { name: 'Lịch của tôi' }).click()
    await page.getByRole('tab', { name: 'Quản lý menu' }).click()

    const dishRow = page.locator('.dish-row', { hasText: dishName })
    await expect(dishRow).toBeVisible()

    // Mark unavailable
    await dishRow.getByRole('button', { name: 'Đánh dấu hết món' }).click()
    await expect(dishRow.getByText('Hết món')).toBeVisible()

    // Cancel deletion changes nothing
    await dishRow.getByRole('button', { name: 'Xóa' }).click()
    await dishRow.getByRole('button', { name: 'Hủy' }).click()
    await expect(dishRow).toBeVisible()

    // Close workspace and inspect F3 Venue Detail modal
    await page.getByRole('dialog', { name: 'Trung tâm DineVina' }).getByRole('button', { name: 'Đóng', exact: true }).click()
    const venueCard = page.locator('.venue-card', { hasText: 'Nhà Hàng Việt Xưa Sài Gòn' })
    await venueCard.getByRole('button', { name: 'Chi tiết' }).click()
    await page.getByRole('tab', { name: /Thực đơn/ }).click()

    const detailDish = page.locator('.menu-grid article', { hasText: dishName })
    await expect(detailDish).toBeVisible()
    await expect(detailDish).toHaveClass(/unavailable/)
    await expect(detailDish.getByText('Món đặc trưng')).toBeVisible()
    await expect(detailDish.getByText('299.000đ')).toBeVisible()
    await expect(detailDish.getByText('Hết món')).toBeVisible()

    // Cleanup: confirm delete and verify removed from F3 detail
    await page.getByRole('dialog', { name: /Chi tiết Nhà Hàng Việt Xưa Sài Gòn/ }).getByRole('button', { name: 'Đóng', exact: true }).click()
    await page.getByRole('button', { name: 'Lịch của tôi' }).click()
    await page.getByRole('tab', { name: 'Quản lý menu' }).click()

    const rowToDelete = page.locator('.dish-row', { hasText: dishName })
    await rowToDelete.getByRole('button', { name: 'Xóa' }).click()
    await rowToDelete.getByRole('button', { name: 'Xác nhận xóa' }).click()
    await expect(rowToDelete).toHaveCount(0)

    await page.getByRole('dialog', { name: 'Trung tâm DineVina' }).getByRole('button', { name: 'Đóng', exact: true }).click()
    await venueCard.getByRole('button', { name: 'Chi tiết' }).click()
    await page.getByRole('tab', { name: /Thực đơn/ }).click()
    await expect(page.locator('.menu-grid article', { hasText: dishName })).toHaveCount(0)
  })
})
