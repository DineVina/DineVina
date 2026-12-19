import { expect, test } from '@playwright/test'

const PARTNER_URL = 'http://127.0.0.1:5174'

test.describe('F7 Availability & Partner Portal', () => {
  test('partner signs in on dedicated portal and navigates F5 queue & F7 dashboard', async ({ page }) => {
    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })

    await expect(page.getByRole('heading', { name: 'Đăng nhập Cổng đối tác' })).toBeVisible()
    await page.getByLabel('Mã nhân viên đối tác').fill('partner-demo')
    await page.getByRole('button', { name: 'Đăng nhập cổng đối tác' }).click()

    await expect(page.getByRole('heading', { name: 'Điều phối vận hành nhà hàng' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Hàng chờ & xử lý đặt bàn' })).toBeVisible()

    await page.getByRole('tab', { name: 'Lịch mở cửa & Tổng quan' }).click()
    await expect(page.locator('.f7-summary-grid').getByText('Chờ xác nhận', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Yêu cầu đặt bàn' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Yêu cầu đặt tiệc' })).toBeVisible()
    await expect(page.getByText(/DVF7|DVF70001/).first()).toBeVisible()

    await page.getByRole('tab', { name: 'Giờ & sức chứa' }).click()
    await expect(page.getByRole('heading', { name: 'Giờ mở cửa & sức chứa' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Khung giờ khóa' })).toBeVisible()
    await expect(page.locator('.f7-capacity input')).toHaveValue(/\d+/)
    await expect(page.getByText('Thứ 2')).toBeVisible()
    await expect(page.getByText('Chủ nhật')).toBeVisible()
  })

  test('public availability API returns persistent slot configuration', async ({ request }) => {
    const response = await request.get(
      'http://127.0.0.1:8000/api/venues/v-hcmc-001/availability?date=2027-01-05&party_size=2',
    )
    expect(response.ok()).toBeTruthy()
    const body = await response.json()
    expect(body.venue_id).toBe('v-hcmc-001')
    expect(body.slot_granularity_minutes).toBe(30)
    expect(body.slots.length).toBeGreaterThan(0)
    expect(body.slots[0]).toHaveProperty('remaining_capacity')
    expect(body.slots[0]).toHaveProperty('is_blocked')
  })
})
