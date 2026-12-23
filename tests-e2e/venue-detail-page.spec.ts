import { expect, test } from '@playwright/test'

const WEB_URL = 'http://127.0.0.1:5173'

// Các phần tử [data-reveal] chỉ hiện khi bật hiệu ứng chuyển động, nên test này tắt chế độ giảm chuyển động.
test.use({ reducedMotion: 'no-preference' })

test('trang /nha-hang/:id quay lại trang chủ vẫn hiện danh sách nhà hàng', async ({ page }) => {
  await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
  const firstCard = page.locator('#restaurants .venue-card').first()
  await firstCard.scrollIntoViewIfNeeded()
  await expect(firstCard).toHaveCSS('opacity', '1')

  await firstCard.getByRole('button', { name: /Xem chi tiết/ }).click()
  await expect(page).toHaveURL(/\/nha-hang\//)
  const detail = page.getByRole('main', { name: /^Chi tiết / })
  await expect(detail).toBeVisible()
  await expect(detail.getByRole('button', { name: 'Đặt bàn' })).toBeVisible()

  await detail.getByRole('navigation', { name: 'Đường dẫn' }).getByRole('button', { name: 'Khám phá' }).click()
  await expect(page).toHaveURL(`${WEB_URL}/`)
  const cardAfterBack = page.locator('#restaurants .venue-card').first()
  await cardAfterBack.scrollIntoViewIfNeeded()
  await expect(cardAfterBack).toHaveCSS('opacity', '1')
  await expect(page.locator('.promo-card').first()).toHaveCSS('opacity', '1')

  // Nút Back của trình duyệt cũng phải hiện lại danh sách.
  await cardAfterBack.getByRole('button', { name: /Xem chi tiết/ }).click()
  await expect(page).toHaveURL(/\/nha-hang\//)
  await page.goBack()
  await expect(page.locator('#restaurants .venue-card').first()).toHaveCSS('opacity', '1')
})

test('đường dẫn nhà hàng không tồn tại hiện trang 404', async ({ page }) => {
  await page.goto(`${WEB_URL}/nha-hang/khong-ton-tai`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Không tìm thấy nhà hàng này' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/')
})
