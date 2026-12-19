import { expect, test } from '@playwright/test'

const PARTNER_URL = 'http://127.0.0.1:5174'
const WEB_URL = 'http://127.0.0.1:5173'

test.describe('F4 Menu Management & Customer Viewing', () => {
  test('partner creates, toggles availability, and deletes dish with immediate F3 visibility', async ({
    page,
    browser,
  }) => {
    const dishName = `Món E2E F4 ${Date.now()}`

    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: 'Đăng nhập Cổng đối tác' })).toBeVisible()
    await page.getByLabel('Mã nhân viên đối tác').fill('partner-demo')
    await page.getByRole('button', { name: 'Đăng nhập cổng đối tác' }).click()
    await expect(page.getByRole('heading', { name: 'Điều phối vận hành nhà hàng' })).toBeVisible()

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

    // Reload page and confirm session + DB persistence
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: 'Điều phối vận hành nhà hàng' })).toBeVisible()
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

    // Customer inspects F3 Venue Detail modal on Web Portal
    const customerContext = await browser.newContext()
    const customerPage = await customerContext.newPage()
    try {
      await customerPage.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
      const venueCard = customerPage.locator('.venue-card', { hasText: 'Nhà Hàng Việt Xưa Sài Gòn' })
      await venueCard.getByRole('button', { name: 'Chi tiết' }).click()
      await customerPage.getByRole('tab', { name: /Thực đơn/ }).click()

      const detailDish = customerPage.locator('.menu-grid article', { hasText: dishName })
      await expect(detailDish).toBeVisible()
      await expect(detailDish).toHaveClass(/unavailable/)
      await expect(detailDish.getByText('Món đặc trưng')).toBeVisible()
      await expect(detailDish.getByText('299.000đ')).toBeVisible()
      await expect(detailDish.getByText('Hết món')).toBeVisible()

      // Cleanup: confirm delete on Partner Portal and verify removed from F3 detail
      const rowToDelete = page.locator('.dish-row', { hasText: dishName })
      await rowToDelete.getByRole('button', { name: 'Xóa' }).click()
      await rowToDelete.getByRole('button', { name: 'Xác nhận xóa' }).click()
      await expect(rowToDelete).toHaveCount(0)

      await customerPage.reload({ waitUntil: 'domcontentloaded' })
      const reloadedCard = customerPage.locator('.venue-card', { hasText: 'Nhà Hàng Việt Xưa Sài Gòn' })
      await reloadedCard.getByRole('button', { name: 'Chi tiết' }).click()
      await customerPage.getByRole('tab', { name: /Thực đơn/ }).click()
      await expect(customerPage.locator('.menu-grid article', { hasText: dishName })).toHaveCount(0)
    } finally {
      await customerContext.close()
    }
  })
})
