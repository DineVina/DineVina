import { expect, test, type Page } from '@playwright/test'

const WEB_URL = 'http://127.0.0.1:5173'

const SECTIONS = [
  { link: 'Ưu đãi', id: 'deals' },
  { link: 'Đặt tiệc', id: 'events' },
  { link: 'Khám phá', id: 'restaurants' },
]

// Lỗi chỉ lộ ra khi trang cuộn mượt như trình duyệt mặc định của khách.
test.use({ reducedMotion: 'no-preference' })

async function openHome(page: Page) {
  await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('#restaurants .venue-card').first()).toBeAttached()
}

/** Section nằm ngay dưới header: không bị che (sai số làm tròn 2px), và cách header không quá 24px. */
async function expectSectionBelowHeader(page: Page, id: string) {
  await expect(async () => {
    const gap = await page.evaluate((sectionId) => {
      const header = document.querySelector('.site-header')!.getBoundingClientRect()
      return document.getElementById(sectionId)!.getBoundingClientRect().top - header.bottom
    }, id)
    expect(gap).toBeGreaterThanOrEqual(-2)
    expect(gap).toBeLessThanOrEqual(24)
  }).toPass({ timeout: 8_000 })
}

test('bấm mục trên thanh điều hướng cuộn tới đúng section', async ({ page }) => {
  await openHome(page)
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' })
  for (const { link, id } of SECTIONS) {
    await nav.getByRole('link', { name: link }).click()
    await expect(page).toHaveURL(`${WEB_URL}/#${id}`)
    await expectSectionBelowHeader(page, id)
  }
})

test('thanh điều hướng nhanh trên điện thoại cuộn tới đúng section', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const { link, id } of SECTIONS) {
    await openHome(page)
    await page.getByRole('navigation', { name: 'Điều hướng nhanh' }).getByRole('link', { name: link }).click()
    await expectSectionBelowHeader(page, id)
  }
})

test('bấm mục từ trang Giới thiệu mở trang chủ tại đúng section', async ({ page }) => {
  for (const { link, id } of SECTIONS) {
    await page.goto(`${WEB_URL}/gioi-thieu`, { waitUntil: 'domcontentloaded' })
    await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: link }).click()
    await expect(page.locator('#restaurants .venue-card').first()).toBeAttached()
    await expectSectionBelowHeader(page, id)
  }
})

test('nút Back từ trang nhà hàng về lại đúng vị trí cuộn cũ', async ({ page }) => {
  await openHome(page)
  const detailButton = page.locator('#restaurants .venue-card').last().getByRole('button', { name: /Xem chi tiết/ })
  await detailButton.scrollIntoViewIfNeeded()
  await page.waitForTimeout(800)
  const before = await page.evaluate(() => window.scrollY)
  expect(before).toBeGreaterThan(300)

  await detailButton.click()
  await expect(page).toHaveURL(/\/nha-hang\//)
  await expect(page.getByRole('main', { name: /^Chi tiết / })).toBeVisible()
  await page.goBack()
  await expect.poll(async () => Math.abs(await page.evaluate(() => window.scrollY) - before)).toBeLessThanOrEqual(4)
})
