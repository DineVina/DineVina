import { expect, test } from '@playwright/test'
import {
  SEED_ADMIN_EMAIL,
  SEED_CUSTOMER_EMAIL,
  SEED_PARTNER_EMAIL,
  signInAdmin,
  signInCustomer,
  signInPartner,
} from './support/auth'

const WEB_URL = 'http://127.0.0.1:5173'
const PARTNER_URL = 'http://127.0.0.1:5174'
const ADMIN_URL = 'http://127.0.0.1:5175'

function openFutureIso(daysAhead: number): string {
  const now = new Date()
  const vnDate = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
  }).format(now)
  const [y, m, d] = vnDate.split('-').map(Number)
  for (let offset = daysAhead; offset < daysAhead + 10; offset += 1) {
    const dt = new Date(Date.UTC(y, m - 1, d + offset))
    if (dt.getUTCDay() !== 1) return dt.toISOString().slice(0, 10)
  }
  return new Date(Date.UTC(y, m - 1, d + daysAhead)).toISOString().slice(0, 10)
}

test.describe('F6 Event Inquiries, Proposals, Allocations & Cancellation', () => {
  test('customer submits, partner proposes multi-slot seats, customer accepts, partner confirms, admin audits & approves cancel', async ({
    browser,
  }) => {
    const eventDate = openFutureIso(28)
    const uniqueNote = `E2E-F6-${Date.now()}`

    // 1. Customer submits event inquiry on apps/web
    const custCtx = await browser.newContext()
    const custPage = await custCtx.newPage()
    await custPage.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await custPage.getByRole('button', { name: 'Đăng nhập' }).first().click()
    await signInCustomer(custPage, SEED_CUSTOMER_EMAIL)
    await expect(custPage.getByRole('button', { name: /Minh Anh/i })).toBeVisible()

    await custPage.getByRole('button', { name: /Gửi yêu cầu đặt tiệc/i }).first().click()
    const modal = custPage.getByRole('dialog', { name: 'Gửi yêu cầu đặt tiệc' })
    await expect(modal).toBeVisible()
    await modal.getByRole('combobox', { name: 'Nhà hàng' }).selectOption('v-hcmc-001')
    await modal.getByLabel('Số điện thoại').fill('0909888777')
    await modal.getByLabel('Ngày tổ chức').fill(eventDate)
    await modal.getByLabel(/Số khách/).fill('8')
    await modal.getByLabel('Ngân sách tối thiểu (VND)').fill('5000000')
    await modal.getByLabel('Ngân sách tối đa (VND)').fill('15000000')
    await modal.getByLabel('Yêu cầu đặc biệt').fill(uniqueNote)
    await modal.getByRole('button', { name: 'Gửi yêu cầu đặt tiệc' }).click()

    await expect(modal.getByRole('heading', { name: 'Đã gửi yêu cầu đặt tiệc!' })).toBeVisible()
    const codeText = (await modal.locator('.eyebrow').textContent()) ?? ''
    const codeMatch = codeText.match(/EV-[A-Z0-9]+/)
    expect(codeMatch).not.toBeNull()
    const inquiryCode = codeMatch![0]
    await modal.getByRole('button', { name: 'Hoàn tất' }).click()

    // 2. Partner views inquiry in Yêu cầu tiệc tab and sends proposal v1 (10 seats != 8 guests, 18:00-19:30)
    const partnerCtx = await browser.newContext()
    const partnerPage = await partnerCtx.newPage()
    await partnerPage.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await signInPartner(partnerPage, SEED_PARTNER_EMAIL)
    await expect(partnerPage.getByRole('heading', { name: 'Điều phối vận hành nhà hàng' })).toBeVisible()

    await partnerPage.getByRole('tab', { name: 'Yêu cầu tiệc' }).click()
    await partnerPage.getByRole('button', { name: new RegExp(inquiryCode) }).click()
    await expect(partnerPage.getByText(uniqueNote).first()).toBeVisible()

    await partnerPage.getByLabel('Ngày tổ chức').fill(eventDate)
    await partnerPage.getByLabel('Giờ bắt đầu').selectOption('18:00')
    await partnerPage.getByLabel('Giờ kết thúc').selectOption('19:30')
    await expect(partnerPage.getByText(/Còn tối đa \d+ ghế trong toàn bộ khoảng thời gian/)).toBeVisible()
    const seats = partnerPage.getByLabel(/Số ghế giữ chỗ/)
    const limit = Number(await seats.getAttribute('max'))
    expect(limit).toBeGreaterThanOrEqual(10)
    await seats.fill(String(limit + 1))
    await expect(partnerPage.getByRole('button', { name: 'Gửi báo giá cho khách' })).toBeDisabled()
    await seats.fill('10')
    await partnerPage.getByLabel('Tổng giá (VND, > 0)').fill('9000000')
    await partnerPage.getByLabel('Tóm tắt gói / thực đơn').fill('Set menu E2E 6 mon')
    await partnerPage.getByRole('button', { name: 'Gửi báo giá cho khách' }).click()
    await expect(partnerPage.getByText('Báo giá hiện hành v1')).toBeVisible()
    await expect(partnerPage.locator('.event-timeline')).toContainText('(Nhân viên nhà hàng)')

    // 3. Customer opens Lịch của tôi -> Sự kiện, sees seat mismatch warning, accepts v1
    await custPage.getByRole('button', { name: /Lịch của tôi/i }).click()
    const ws = custPage.getByRole('dialog', { name: 'Trung tâm DineVina' })
    await ws.getByRole('tab', { name: 'Sự kiện' }).click()
    await ws.getByRole('button', { name: new RegExp(inquiryCode) }).click()
    await expect(ws.getByText(/số ghế giữ chỗ \(10\) khác số khách dự kiến \(8\)/i)).toBeVisible()
    await expect(ws.getByText('Phiên bản dữ liệu', { exact: false })).toHaveCount(0)
    await expect(ws.locator('.event-timeline')).toContainText('(Thực khách)')
    await expect(ws.locator('.event-timeline')).toContainText('(Nhân viên nhà hàng)')
    const accept = ws.getByRole('button', { name: 'Chấp nhận báo giá v1' })
    const confirmation = ws.getByRole('alertdialog', { name: 'Chấp nhận báo giá v1?' })
    await accept.click()
    await expect(confirmation).toBeVisible()
    await expect(confirmation).toContainText('10 ghế')
    await expect(confirmation.getByRole('button', { name: 'Quay lại' })).toBeFocused()
    await confirmation.getByRole('button', { name: 'Quay lại' }).click()
    await expect(confirmation).toHaveCount(0)
    await expect(accept).toBeFocused()
    await accept.click()
    await custPage.keyboard.press('Escape')
    await expect(confirmation).toHaveCount(0)
    await expect(accept).toBeFocused()
    await accept.click()
    await confirmation.getByRole('button', { name: 'Xác nhận chấp nhận' }).click()
    await expect(ws.getByText('Khách đã chấp nhận').first()).toBeVisible()

    // 4. Partner confirms -> sees 3 Active F7 slot pills (18:00, 18:30, 19:00)
    await partnerPage.getByRole('button', { name: 'Làm mới' }).click()
    await partnerPage.getByRole('button', { name: new RegExp(inquiryCode) }).click()
    await partnerPage.getByRole('button', { name: 'Xác nhận tiệc & giữ chỗ' }).click()
    await expect(partnerPage.getByText('Đã xác nhận').first()).toBeVisible()
    await expect(partnerPage.getByText('18:00 · 10 ghế (Đang giữ)')).toBeVisible()
    await expect(partnerPage.getByText('18:30 · 10 ghế (Đang giữ)')).toBeVisible()
    await expect(partnerPage.getByText('19:00 · 10 ghế (Đang giữ)')).toBeVisible()

    // 5. Customer requests cancellation
    await ws.getByRole('button', { name: 'Làm mới' }).click()
    await ws.getByRole('button', { name: new RegExp(inquiryCode) }).click()
    await ws.getByLabel('Lý do yêu cầu hủy tiệc').fill('Doi lich E2E')
    await ws.getByRole('button', { name: 'Gửi yêu cầu hủy tiệc' }).click()
    await expect(ws.getByText(/Đang chờ duyệt hủy tiệc/i)).toBeVisible()

    // 6. Admin audits inquiry & approves cancellation -> releases slots
    const adminCtx = await browser.newContext()
    const adminPage = await adminCtx.newPage()
    await adminPage.goto(ADMIN_URL, { waitUntil: 'domcontentloaded' })
    await signInAdmin(adminPage, SEED_ADMIN_EMAIL)
    await adminPage.getByRole('tab', { name: 'Yêu cầu tiệc' }).click()
    await adminPage.getByRole('button', { name: new RegExp(inquiryCode) }).click()
    await expect(adminPage.getByText('Yêu cầu hủy từ')).toBeVisible()
    await adminPage.getByLabel('Lý do quyết định của quản trị viên').fill('Admin duyet huy E2E')
    await adminPage.getByRole('button', { name: 'Duyệt hủy & nhả chỗ' }).click()
    await expect(adminPage.locator('.event-detail-card .staff-badge', { hasText: 'Đã hủy' })).toBeVisible()
    await expect(adminPage.getByText('Đã duyệt hủy tiệc và nhả chỗ đã giữ.')).toBeVisible()
    await expect(adminPage.locator('.event-timeline')).toContainText('(Quản trị viên)')

    await custCtx.close()
    await partnerCtx.close()
    await adminCtx.close()
  })
})
