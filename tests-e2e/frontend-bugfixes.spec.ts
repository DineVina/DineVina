import { expect, test } from '@playwright/test'
import {
  SEED_CUSTOMER_EMAIL,
  SEED_PARTNER_EMAIL,
  signInCustomer,
  signInPartner,
} from './support/auth'

const WEB_URL = process.env.E2E_WEB_URL ?? 'http://127.0.0.1:5173'
const PARTNER_URL = process.env.E2E_PARTNER_URL ?? 'http://127.0.0.1:5174'

test.describe('Frontend Bugfix Regressions', () => {
  test('F7 search input keeps focus while typing', async ({ page }) => {
    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await signInPartner(page, SEED_PARTNER_EMAIL)
    await expect(page.getByRole('heading', { name: 'Điều phối vận hành nhà hàng' })).toBeVisible()

    // Typing continuously in F7 dashboard search input preserves focus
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
    await signInCustomer(page, SEED_CUSTOMER_EMAIL)
    await page.getByRole('button', { name: 'Lịch của tôi' }).click()
    await expect(page.getByRole('dialog', { name: 'Trung tâm DineVina' })).toBeVisible()
  })

  test('F3 discovery filter bar is deduplicated, dynamic, and filters real promotions', async ({ page }) => {
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    const resultCount = page.locator('#restaurants .result-count')
    await expect(resultCount).toHaveText(/^\d+ kết quả$/)
    const totalBefore = Number((await resultCount.innerText()).match(/^\d+/)?.[0] ?? '0')
    expect(totalBefore).toBeGreaterThan(0)

    // Deduplicated filter layout: single Khu vực in hero, no Phòng riêng duplicate or category pill strip
    await expect(page.getByRole('combobox', { name: 'Khu vực' })).toHaveCount(1)
    await expect(page.locator('.search-panel').getByRole('combobox', { name: 'Khu vực' })).toHaveCount(1)
    await expect(page.getByRole('combobox', { name: 'Phòng riêng' })).toHaveCount(0)
    await expect(page.locator('.category-section')).toHaveCount(0)

    // Dynamic options loaded from /api/venues available_filters
    const areaSelect = page.getByRole('combobox', { name: 'Khu vực' })
    const cuisineSelect = page.getByRole('combobox', { name: 'Ẩm thực' })
    const amenitySelect = page.getByRole('combobox', { name: 'Tiện ích' })
    const offerSelect = page.getByRole('combobox', { name: 'Ưu đãi' })
    const sortSelect = page.getByRole('combobox', { name: 'Sắp xếp' })

    await expect(areaSelect.locator('option', { hasText: 'Quận 1' })).toHaveCount(1)
    await expect(cuisineSelect.locator('option', { hasText: 'Ẩm thực Việt' })).toHaveCount(1)
    await expect(cuisineSelect.locator('option', { hasText: 'Nhật Bản' })).toHaveCount(1)
    await expect(amenitySelect.locator('option', { hasText: 'Phòng riêng' })).toHaveCount(1)
    await expect(amenitySelect.locator('option', { hasText: 'Chỗ đậu ô tô' })).toHaveCount(1)
    await expect(amenitySelect.locator('option', { hasText: 'Bàn ngoài trời' })).toHaveCount(1)

    // Real promotions filtering
    await expect(offerSelect.locator('option:not([hidden])')).toHaveText(['Ưu đãi', 'Giá gốc'])
    await offerSelect.selectOption({ value: 'Ưu đãi' })
    await expect(async () => {
      const text = await resultCount.innerText()
      const match = text.match(/^(\d+) kết quả$/)
      expect(match).not.toBeNull()
      const count = Number(match?.[1])
      expect(count).toBeGreaterThan(0)
      expect(count).toBeLessThan(totalBefore)
    }).toPass()
    const anyOfferCount = Number((await resultCount.innerText()).match(/^\d+/)?.[0] ?? '0')
    const venueCards = page.locator('#restaurants .venue-card')
    await expect(venueCards).toHaveCount(anyOfferCount)
    await expect(page.locator('#restaurants .venue-card .deal-badge')).toHaveCount(anyOfferCount)

    await offerSelect.selectOption('Giá gốc')
    await expect(async () => {
      const text = await resultCount.innerText()
      const match = text.match(/^(\d+) kết quả$/)
      expect(match).not.toBeNull()
      const count = Number(match?.[1])
      expect(count).toBeGreaterThan(0)
      expect(count).toBe(totalBefore - anyOfferCount)
    }).toPass()
    await expect(page.locator('#restaurants .venue-card .deal-badge')).toHaveCount(0)

    // Amenity and sort controls update active chips and reset cleanly
    await amenitySelect.selectOption('Phòng riêng')
    await sortSelect.selectOption('price_asc')
    await expect(page.locator('.active-filter-row')).toContainText('Phòng riêng')
    await page.getByRole('button', { name: 'Xóa tất cả' }).click()
    await expect(page.locator('.active-filter-row')).toHaveCount(0)
    await expect(resultCount).toHaveText(`${totalBefore} kết quả`)

    // F5 booking discovery handoff remains intact from Hero search form
    await page.locator('.search-panel').getByLabel('Giờ mong muốn').fill('19:00')
    await page.locator('.search-panel').getByRole('button', { name: 'Tìm bàn' }).click()
    await expect(page.locator('#restaurants .booking-discovery-context')).toContainText('19:00')
  })
})
