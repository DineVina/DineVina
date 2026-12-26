import { expect, test } from '@playwright/test'

const WEB_URL = process.env.E2E_WEB_URL ?? 'http://127.0.0.1:5173'

function futureNonMondayIso(daysAhead = 5): string {
  const target = new Date(Date.now() + daysAhead * 86_400_000)
  while (target.getUTCDay() === 1) {
    target.setUTCDate(target.getUTCDate() + 1)
  }
  return target.toISOString().slice(0, 10)
}

test.describe('F9 Explainable Restaurant Recommendation & Fallback', () => {
  test('keeps the assistant open when interacting with its scrollbar', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Mở trợ lý AI' }).click()
    const dialog = page.getByRole('dialog', { name: 'Gợi ý nhà hàng thông minh' })
    const bounds = await dialog.boundingBox()
    if (!bounds) throw new Error('Assistant dialog is not visible')

    await dialog.getByLabel(/Mô tả nhu cầu bằng một câu/).fill('Bữa tối gia đình')
    // Browsers can target the dialog itself when its scrollbar is pressed.
    await dialog.dispatchEvent('mousedown', {
      clientX: bounds.x + bounds.width - 2,
      clientY: bounds.y + bounds.height / 2,
      bubbles: true,
    })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel(/Mô tả nhu cầu bằng một câu/)).toHaveValue('Bữa tối gia đình')

    await page.mouse.click(bounds.x - 10, bounds.y + bounds.height / 2)
    await expect(dialog).toHaveCount(0)
  })

  test('ranks approved venues from natural query, enforces consent, hands off to F5, and falls back to F3', async ({
    page,
  }) => {
    const targetDate = futureNonMondayIso(6)

    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await expect(page.getByText(/nhà hàng đã duyệt/)).toBeVisible()

    // Open F9 AI Recommender from FAB
    await page.getByRole('button', { name: 'Mở trợ lý AI' }).click()
    const dialog = page.getByRole('dialog', { name: 'Gợi ý nhà hàng thông minh' })
    await expect(dialog.getByRole('heading', { name: /Gợi ý nhà hàng đúng gu/ })).toBeVisible()

    // 1. Declining consent blocks recommendation request with clear inline alert
    const consentBox = dialog.getByLabel(/Tôi đồng ý để DineVina xử lý/)
    await consentBox.uncheck()
    await dialog.getByRole('button', { name: 'Nhận gợi ý ngay' }).click()
    await expect(dialog.getByRole('alert')).toContainText('đồng ý xử lý sở thích')

    // 2. Grant consent & submit natural language description + future date
    await consentBox.check()
    await dialog
      .getByLabel(/Mô tả nhu cầu bằng một câu/)
      .fill('Tối 19:00 tìm quán có Phở bò Wagyu cho 4 người ở Quận 1 có phòng riêng')
    await dialog.getByLabel('Ngày dự kiến').fill(targetDate)
    await dialog.getByLabel('Giờ mong muốn').fill('19:00')
    await dialog.getByLabel('Số khách').fill('4')
    await dialog.getByRole('button', { name: 'Nhận gợi ý ngay' }).click()

    const cards = dialog.locator('.recommender-card')
    await expect(cards.first()).toBeVisible()
    await expect(cards.first()).toContainText('Nhà Hàng Việt Xưa Sài Gòn')
    await expect(cards.first().locator('.recommender-explanation')).toContainText('Lý do gợi ý:')
    await expect(cards.first()).toContainText('Đã duyệt')
    await expect(dialog.locator('.recommender-relaxed-list')).toHaveCount(0)
    await expect(dialog).not.toContainText('v-unapproved')

    // 3. Handoff to F5 BookingFlow with pre-filled criteria
    await cards.first().getByRole('button', { name: /Đặt bàn/ }).click()
    const bookingDialog = page.getByRole('dialog', { name: 'Đặt bàn' })
    await expect(bookingDialog.getByRole('heading', { name: 'Nhà Hàng Việt Xưa Sài Gòn' })).toBeVisible()
    await expect(bookingDialog.getByRole('spinbutton', { name: 'Số khách' })).toHaveValue('4')
    await expect(bookingDialog.getByRole('heading', { name: 'Chọn ngày giờ' })).toBeVisible()
    await expect(bookingDialog.getByRole('group', { name: 'Chọn giờ đến' })).toBeVisible()
    await bookingDialog.getByRole('button', { name: 'Đóng' }).click()

    // 4. Zero-match fallback (50 guests exceeds F7 per-slot cap) -> F3 manual filter handoff
    await page.getByRole('button', { name: 'Mở trợ lý AI' }).click()
    const dialogRetry = page.getByRole('dialog', { name: 'Gợi ý nhà hàng thông minh' })
    await dialogRetry.getByLabel(/Mô tả nhu cầu bằng một câu/).fill('')
    await dialogRetry.getByLabel('Ngày dự kiến').fill(targetDate)
    await dialogRetry.getByLabel('Giờ mong muốn').fill('19:00')
    await dialogRetry.getByLabel('Số khách').fill('50')
    await dialogRetry.getByLabel('Khu vực').selectOption('Quận 1')
    await dialogRetry.getByRole('button', { name: 'Nhận gợi ý ngay' }).click()

    await expect(
      dialogRetry.getByRole('button', { name: 'Chuyển sang tìm kiếm với bộ lọc gần nhất' }),
    ).toBeVisible()
    await dialogRetry
      .getByRole('button', { name: 'Chuyển sang tìm kiếm với bộ lọc gần nhất' })
      .click()

    const expectedDateLabel = targetDate.split('-').reverse().join('/')
    await expect(dialogRetry).toHaveCount(0)
    await expect(page.locator('#restaurants')).toContainText(`${expectedDateLabel} · 50 khách · 19:00`)
  })
})
