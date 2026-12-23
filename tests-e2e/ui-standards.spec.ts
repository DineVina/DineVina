import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { signInAdmin, signInCustomer, signInPartner } from './support/auth'

const PARTNER_URL = 'http://127.0.0.1:5174/'
const ADMIN_URL = 'http://127.0.0.1:5175/'
const VIEWPORTS = [{ width: 1440, height: 900 }, { width: 375, height: 812 }]
// Mã phân hệ, mã use case, khóa vai trò và câu lỗi mặc định của trình duyệt không được hiện ra giao diện.
const INTERNAL_TEXT = /\(F\d\)|\b(?:trên F3|(?:chỗ|slot|đơn|menu|thực đơn|tìm kiếm|bộ lọc) F\d|thông minh F9|UC-[A-Z]+\d+|FR-\d+|partner_staff|created_draft|Failed to fetch)|\((?:draft|pending|submitted|approved)\)/i

function collectPageErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

async function expectCleanScreen(page: Page, scope: Locator) {
  await expect(scope).toBeVisible()
  await expect(scope).not.toContainText(INTERNAL_TEXT)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

async function expectDialogKeyboard(page: Page) {
  const dialog = page.locator('dialog[open]')
  await expectCleanScreen(page, dialog)
  for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
    await page.keyboard.press(key)
    // Từ phần tử cuối, Tab có thể sang thanh công cụ của trình duyệt (body), nhưng không xuống trang bên dưới.
    expect(await page.evaluate(() => {
      const active = document.activeElement
      return active === document.body || Boolean(active?.closest('dialog[open]'))
    })).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
}

test.describe('Tiêu chuẩn UI/UX trên ba cổng (#53)', () => {
  for (const viewport of VIEWPORTS) {
    test(`khách: popup không tràn ngang, đóng bằng Escape, không lộ mã nội bộ (${viewport.width}px)`, async ({ page }) => {
      const errors = collectPageErrors(page)
      await page.setViewportSize(viewport)
      await page.goto('/')
      await expect(page.locator('.venue-card').first()).toBeVisible()
      await expectCleanScreen(page, page.locator('main'))

      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
      await expectDialogKeyboard(page)
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
      await signInCustomer(page, 'minhanh@dinevina.vn')
      await expect(page.getByRole('button', { name: 'Lịch của tôi' })).toBeVisible()
      await expect(page.locator('dialog[open]')).toHaveCount(0)

      for (const opener of [
        page.getByRole('button', { name: 'Lịch của tôi' }),
        page.getByRole('button', { name: 'Mở trợ lý AI' }),
        page.getByRole('button', { name: /Gửi yêu cầu đặt tiệc/ }).first(),
        page.locator('.venue-card .primary-button').first(),
      ]) {
        await opener.click()
        await expectDialogKeyboard(page)
      }
      expect(errors).toEqual([])
    })

    for (const portal of [
      { name: 'đối tác', url: PARTNER_URL, signIn: signInPartner, open: 'Mở menu điều hướng', sidebar: '#partner-sidebar' },
      { name: 'quản trị', url: ADMIN_URL, signIn: signInAdmin, open: 'Mở thanh bên', sidebar: '#admin-sidebar' },
    ]) {
      test(`${portal.name}: mọi phân hệ không tràn ngang, không lộ mã nội bộ (${viewport.width}px)`, async ({ page }) => {
        const errors = collectPageErrors(page)
        await page.setViewportSize(viewport)
        await page.goto(portal.url)
        await portal.signIn(page)
        const tabs = page.locator(`${portal.sidebar} [role=tab]`)
        await expect(tabs).not.toHaveCount(0)
        for (let index = 0; index < await tabs.count(); index++) {
          if (viewport.width < 500) await page.getByRole('button', { name: portal.open }).click()
          await expect(page.locator(portal.sidebar)).not.toContainText(INTERNAL_TEXT)
          await tabs.nth(index).click()
          await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true')
          await expect(page.getByText(/^Đang tải/)).toHaveCount(0)
          await expectCleanScreen(page, page.locator('main'))
        }
        expect(errors).toEqual([])
      })
    }
  }

  test('khách: nút "Làm mới" của yêu cầu tiệc không chạm nút đóng popup', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS[0])
    await page.goto('/')
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await signInCustomer(page, 'minhanh@dinevina.vn')
    await page.getByRole('button', { name: 'Lịch của tôi' }).click()
    await page.getByRole('tab', { name: 'Sự kiện' }).click()
    const dialog = page.locator('dialog[open]')
    const refresh = await dialog.getByRole('button', { name: 'Làm mới' }).boundingBox()
    const close = await dialog.getByRole('button', { name: /đóng/i }).first().boundingBox()
    expect(refresh!.x + refresh!.width).toBeLessThanOrEqual(close!.x)
  })

  test('khách: nút trên header và panel thông báo đủ vùng chạm 40px trên điện thoại', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS[1])
    await page.goto('/')
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await signInCustomer(page, 'minhanh@dinevina.vn')
    await page.getByRole('button', { name: /^Thông báo/ }).click()
    for (const name of ['Lịch của tôi', 'Đóng thông báo', 'Đánh dấu tất cả đã đọc']) {
      const box = (await page.getByRole('button', { name }).boundingBox())!
      expect(box.height, name).toBeGreaterThanOrEqual(40)
      expect(box.width, name).toBeGreaterThanOrEqual(40)
    }
  })

  test('đối tác: mất kết nối khi tải menu và yêu cầu tiệc hiện lỗi tiếng Việt, thử lại được', async ({ page }) => {
    await page.goto(PARTNER_URL)
    await signInPartner(page)
    for (const screen of [
      { tab: 'Quản lý menu', url: /\/api\/partner\/venues\/[^/]+\/dishes/, error: 'Không tải được thực đơn', retry: 'Tải lại' },
      { tab: 'Yêu cầu tiệc', url: /\/api\/partner\/event-inquiries/, error: 'Không tải được hàng đợi yêu cầu tiệc', retry: 'Thử lại' },
    ]) {
      await page.route(screen.url, (route) => route.abort('failed'))
      await page.getByRole('tab', { name: screen.tab }).click()
      const alert = page.getByRole('alert').filter({ hasText: screen.error })
      await expect(alert).toContainText('Hãy kiểm tra kết nối mạng rồi thử lại.')
      await page.unroute(screen.url)
      await alert.getByRole('button', { name: screen.retry }).click()
      await expect(alert).toHaveCount(0)
    }
  })

  test('khách: mất kết nối khi tải yêu cầu tiệc không báo nhầm là chưa gửi yêu cầu nào', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await signInCustomer(page, 'minhanh@dinevina.vn')
    await page.route(/\/api\/event-inquiries/, (route) => route.abort('failed'))
    await page.getByRole('button', { name: 'Lịch của tôi' }).click()
    await page.getByRole('tab', { name: 'Sự kiện' }).click()
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('Không tải được danh sách yêu cầu tiệc.')
    await expect(page.getByText('Bạn chưa gửi yêu cầu đặt tiệc nào.')).toHaveCount(0)
    await page.unroute(/\/api\/event-inquiries/)
    await alert.getByRole('button', { name: 'Thử lại' }).click()
    await expect(alert).toHaveCount(0)
  })
})
