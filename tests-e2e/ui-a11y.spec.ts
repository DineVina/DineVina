import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { signInAdmin, signInCustomer, signInPartner } from './support/auth'

const PARTNER_URL = 'http://127.0.0.1:5174/'
const ADMIN_URL = 'http://127.0.0.1:5175/'

async function expectNoHorizontalOverflow(page: Page, width: number) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
}

test.describe('UI/UX & a11y (#53)', () => {
  test('trang chủ đã đăng nhập không tràn ngang trên điện thoại', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await signInCustomer(page, 'minhanh@dinevina.vn')
    await expect(page.getByRole('button', { name: 'Lịch của tôi' })).toBeVisible()
    for (const width of [320, 360, 375, 390, 414]) {
      await page.setViewportSize({ width, height: 812 })
      await expectNoHorizontalOverflow(page, width)
    }
  })

  test('đóng popup bằng Escape trả focus về nút đã mở', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText(/nhà hàng đã duyệt/)).toBeVisible()
    for (const name of ['Mở trợ lý AI', 'Đăng nhập']) {
      const opener = page.getByRole('button', { name, exact: true })
      await opener.press('Enter')
      await expect(page.locator('dialog[open]')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator('dialog[open]')).toHaveCount(0)
      await expect(opener).toBeFocused()
    }
  })

  test('đối tác: ngăn chi tiết và hộp lý do giữ phím Tab, Escape đóng từng lớp', async ({ page }) => {
    await page.goto(PARTNER_URL)
    await signInPartner(page)
    const row = page.locator('article.staff-reservation-card').filter({ has: page.getByRole('button', { name: 'Từ chối' }) }).first()
    const opener = row.locator('.pv2-view')
    await opener.press('Enter')
    const drawer = page.locator('.pv2-drawer')
    await expect(drawer).toBeVisible()
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key)
      await expect(drawer.locator(':focus')).toHaveCount(1)
    }

    const decline = drawer.getByRole('button', { name: 'Từ chối' })
    await decline.press('Enter')
    const reason = page.locator('.staff-reason-card')
    await expect(reason.getByRole('textbox')).toBeFocused()
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab')
      await expect(reason.locator(':focus')).toHaveCount(1)
    }
    await page.keyboard.press('Escape')
    await expect(reason).toHaveCount(0)
    await expect(drawer).toBeVisible()
    await expect(decline).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(drawer).toHaveCount(0)
    await expect(opener).toBeFocused()
  })

  for (const portal of [
    { name: 'đối tác', url: PARTNER_URL, signIn: signInPartner, open: 'Mở menu điều hướng', sidebar: '#partner-sidebar' },
    { name: 'quản trị', url: ADMIN_URL, signIn: signInAdmin, open: 'Mở thanh bên', sidebar: '#admin-sidebar' },
  ]) {
    test(`${portal.name}: menu ẩn trên điện thoại không nhận focus`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 })
      await page.goto(portal.url)
      await portal.signIn(page)
      const opener = page.getByRole('button', { name: portal.open })
      const sidebar = page.locator(portal.sidebar)
      await expect(opener).toBeVisible()
      await expect(sidebar).toBeHidden()
      await opener.press('Enter')
      await expect(sidebar).toBeVisible()
      await expect(sidebar.locator(':focus')).toHaveCount(1)
      await page.keyboard.press('Escape')
      await expect(sidebar).toBeHidden()
      await expect(opener).toBeFocused()
    })
  }

  test('quản trị: tên và địa chỉ nhà hàng không đè nhau trên điện thoại', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(ADMIN_URL)
    await signInAdmin(page)
    for (const tab of [/Duyệt nhà hàng/, /Duyệt khuyến mãi/]) {
      await page.getByRole('button', { name: 'Mở thanh bên' }).click()
      await page.getByRole('tab', { name: tab }).click()
      const row = page.locator('.av2-table-click tbody tr').first()
      await expect(row).toBeVisible()
      const name = (await row.locator('th').boundingBox())!
      const detail = (await row.locator('td').first().boundingBox())!
      expect(detail.y).toBeGreaterThanOrEqual(name.y + name.height)
      await expectNoHorizontalOverflow(page, 375)
    }
  })

  test('đối tác: khi API lỗi không báo nhầm là hàng chờ trống', async ({ page }) => {
    await page.route(/\/api\/partner\/reservations(\?|$)/, (route) => route.abort('failed'))
    await page.goto(PARTNER_URL)
    await signInPartner(page)
    await expect(page.getByRole('alert')).toContainText('Không tải được hàng chờ')
    await expect(page.getByText('Không có yêu cầu đặt bàn nào khớp với bộ lọc hiện tại.')).toHaveCount(0)
  })

  for (const signedIn of [false, true]) {
    test(`trang chủ hiện ngay khi còn kiểm tra phiên (${signedIn ? 'đã' : 'chưa'} đăng nhập)`, async ({ page }) => {
      if (signedIn) {
        await page.goto('/')
        await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
        await signInCustomer(page, 'minhanh@dinevina.vn')
        await expect(page.getByRole('button', { name: 'Lịch của tôi' })).toBeVisible()
      }
      let release = () => {}
      const held = new Promise<void>((resolve) => { release = resolve })
      await page.route('**/api/auth/session', async (route) => {
        await held
        await route.continue()
      })
      await page.goto('/')
      await expect(page.locator('.hero-title-accent')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Tài khoản', exact: true })).toBeDisabled()
      await page.getByRole('button', { name: /Gửi yêu cầu đặt tiệc/ }).first().click()
      await expect(page.locator('dialog[open]')).toHaveCount(0)
      release()
      const eventDialog = page.getByRole('dialog', { name: 'Gửi yêu cầu đặt tiệc' })
      if (signedIn) {
        await expect(eventDialog).toBeVisible()
      } else {
        await expect(page.locator('dialog[open]')).toBeVisible()
        await expect(eventDialog).toHaveCount(0)
      }
    })
  }
})
