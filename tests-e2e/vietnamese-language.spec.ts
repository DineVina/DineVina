import { expect, test } from '@playwright/test'

const portals = [
  process.env.E2E_WEB_URL ?? 'http://127.0.0.1:5173',
  process.env.E2E_PARTNER_URL ?? 'http://127.0.0.1:5174',
  process.env.E2E_ADMIN_URL ?? 'http://127.0.0.1:5175',
]

test('các cổng dùng tiếng Việt và dữ liệu mẫu hiển thị bằng tiếng Việt', async ({ page, request }) => {
  for (const portal of portals) {
    await page.goto(portal, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
  }

  const response = await request.get('http://127.0.0.1:8000/api/venues/rest_01_bep_vina_d1')
  expect(response.ok()).toBeTruthy()
  const venue = await response.json()
  expect(venue.district).toBe('Quận 1')
  expect(venue.description).toContain('Ẩm thực Nam Bộ')
  expect(venue.amenities).toContain('Phòng riêng')
})
