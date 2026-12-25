import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import type { APIRequestContext } from '@playwright/test'
import {
  API_URL,
  SEED_PARTNER2_EMAIL,
  SEED_PARTNER_EMAIL,
  apiLogin,
  apiRegisterCustomer,
  signInCustomer,
  signInPartner,
} from './support/auth'

const PARTNER_URL = 'http://127.0.0.1:5174'
const WEB_URL = 'http://127.0.0.1:5173'
const VENUE_ID = 'v-hcmc-003'
const LOCAL_DATE = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh',
  dateStyle: 'short',
})

async function createPendingBooking(request: APIRequestContext, scenario: string, daysAhead: number) {
  const email = `pa5-ucp06-${scenario}-${randomUUID().slice(0, 8)}@example.test`
  const customer = await apiRegisterCustomer(request, email)
  const date = LOCAL_DATE.format(new Date(Date.now() + daysAhead * 86_400_000))
  const response = await request.post(`${API_URL}/api/reservations`, {
    headers: { Authorization: `Bearer ${customer.access_token}` },
    data: {
      venue_id: VENUE_ID,
      reserved_date: date,
      reserved_time: '19:00',
      party_size: 2,
      customer_name: 'Khách kiểm thử PA5',
      customer_phone: '0900000000',
    },
  })
  expect(response.status(), await response.text()).toBe(201)
  const booking = await response.json()
  expect(booking.status).toBe('Pending confirmation')
  return { email, date, id: booking.id as string, code: booking.reservation_code as string }
}

test.describe('UC-P06 Partner reservation decisions', () => {
  test('customer withdraws a pending request and the partner sees the withdrawal', async ({ page, request }) => {
    const booking = await createPendingBooking(request, 'withdraw', 15)
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await signInCustomer(page, booking.email)
    await page.getByRole('button', { name: 'Lịch của tôi' }).click()
    const workspace = page.getByRole('dialog', { name: 'Trung tâm DineVina' })
    await workspace.getByRole('button', { name: `Rút yêu cầu ${booking.code}` }).click()
    const reason = workspace.getByLabel('Lý do hủy (bắt buộc)')
    await reason.fill('   ')
    await workspace.getByRole('button', { name: 'Xác nhận rút yêu cầu' }).click()
    await expect(workspace.getByRole('alert')).toContainText('Vui lòng nhập lý do hủy.')
    await reason.fill('Thay đổi kế hoạch')
    await workspace.getByRole('button', { name: 'Xác nhận rút yêu cầu' }).click()
    await expect(workspace.getByRole('region', { name: 'Lịch sử trạng thái' })).toContainText('Thay đổi kế hoạch')
    await expect(workspace.getByRole('button', { name: 'Rút yêu cầu', exact: true })).toHaveCount(0)

    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await signInPartner(page, SEED_PARTNER2_EMAIL)
    const card = page.locator('article.staff-reservation-card', { hasText: booking.code })
    await expect(card).toContainText('Khách đã rút yêu cầu')
    await expect(card.getByRole('button', { name: 'Xác nhận', exact: true })).toHaveCount(0)
    await expect(card.getByRole('button', { name: 'Từ chối', exact: true })).toHaveCount(0)
    await card.getByRole('button', { name: 'Xem', exact: true }).click()
    await expect(card.getByRole('status')).toContainText('Khách đã rút yêu cầu')
    await expect(card.locator('.staff-history-box')).toContainText('Thay đổi kế hoạch')
  })

  test('stale withdrawal cannot cancel a booking confirmed by the partner', async ({ page, request }) => {
    const booking = await createPendingBooking(request, 'withdraw-conflict', 16)
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await signInCustomer(page, booking.email)
    await page.getByRole('button', { name: 'Lịch của tôi' }).click()
    const workspace = page.getByRole('dialog', { name: 'Trung tâm DineVina' })
    await workspace.getByRole('button', { name: `Rút yêu cầu ${booking.code}` }).click()
    await workspace.getByLabel('Lý do hủy (bắt buộc)').fill('Thay đổi kế hoạch')

    const partner = await apiLogin(request, SEED_PARTNER2_EMAIL, undefined, 'partner')
    const decision = await request.post(`${API_URL}/api/partner/reservations/${booking.id}/confirm`, {
      headers: { Authorization: `Bearer ${partner.access_token}` },
    })
    expect(decision.status()).toBe(200)
    const [conflict] = await Promise.all([
      page.waitForResponse((response) => response.url().endsWith(`/api/reservations/${booking.id}/cancel`)),
      workspace.getByRole('button', { name: 'Xác nhận rút yêu cầu' }).click(),
    ])
    expect(conflict.status()).toBe(409)
    await expect(workspace.getByRole('status')).toContainText('Đã xác nhận')
    await expect(workspace.getByRole('button', { name: 'Xác nhận rút yêu cầu' })).toHaveCount(0)
    await expect(workspace.getByRole('alert')).toContainText('Trạng thái đã thay đổi')
    await expect(workspace.getByLabel('Lý do hủy (bắt buộc)')).toHaveCount(0)
    await expect(workspace.getByRole('button', { name: 'Xác nhận hủy' })).toHaveCount(0)
    await workspace.getByRole('button', { name: 'Hủy đặt bàn', exact: true }).click()
    await expect(workspace.getByLabel('Lý do hủy (bắt buộc)')).toHaveValue('')
    const history = workspace.getByRole('region', { name: 'Lịch sử trạng thái' })
    await expect(history).toContainText('Đã xác nhận')
    await expect(history).not.toContainText('Khách đã hủy')
  })

  test('refreshing an open withdrawal form after the partner confirms closes the form', async ({ page, request }) => {
    const booking = await createPendingBooking(request, 'withdraw-refresh', 17)
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await signInCustomer(page, booking.email)
    await page.getByRole('button', { name: 'Lịch của tôi' }).click()
    const workspace = page.getByRole('dialog', { name: 'Trung tâm DineVina' })
    await workspace.getByRole('button', { name: `Rút yêu cầu ${booking.code}` }).click()
    await workspace.getByLabel('Lý do hủy (bắt buộc)').fill('Thay đổi kế hoạch')

    const partner = await apiLogin(request, SEED_PARTNER2_EMAIL, undefined, 'partner')
    const decision = await request.post(`${API_URL}/api/partner/reservations/${booking.id}/confirm`, {
      headers: { Authorization: `Bearer ${partner.access_token}` },
    })
    expect(decision.status()).toBe(200)
    await workspace.getByRole('button', { name: 'Cập nhật' }).click()
    await expect(workspace.getByRole('status')).toContainText('Đã xác nhận')
    await expect(workspace.getByLabel('Lý do hủy (bắt buộc)')).toHaveCount(0)
  })

  test('TC-P06-04 hides a pending booking from a different venue partner', async ({ page, request }) => {
    const booking = await createPendingBooking(request, 'other-venue', 12)
    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await signInPartner(page, SEED_PARTNER_EMAIL)
    const queue = page.waitForResponse((response) => {
      const url = new URL(response.url())
      return url.pathname === '/api/partner/reservations' && url.searchParams.get('reserved_date') === booking.date
    })
    await page.getByLabel('Ngày đặt bàn').fill(booking.date)
    expect((await queue).ok()).toBeTruthy()
    await expect(page.getByText('Không có yêu cầu đặt bàn nào khớp với bộ lọc hiện tại.')).toBeVisible()
    await expect(page.getByText(booking.code, { exact: true })).toHaveCount(0)
  })

  test('TC-P06-09 shows only bookings on the selected date', async ({ page, request }) => {
    const selected = await createPendingBooking(request, 'selected-date', 13)
    const other = await createPendingBooking(request, 'other-date', 14)
    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await signInPartner(page, SEED_PARTNER2_EMAIL)
    const selectedCode = page.getByText(selected.code, { exact: true })
    const otherCode = page.getByText(other.code, { exact: true })
    await page.getByLabel('Ngày đặt bàn').fill(other.date)
    await expect(otherCode).toBeVisible()
    await page.getByLabel('Ngày đặt bàn').fill(selected.date)
    await expect(selectedCode).toBeVisible()
    await expect(otherCode).toHaveCount(0)
  })

  for (const scenario of [
    { action: 'confirm', button: 'Xác nhận', status: 'Đã xác nhận', daysAhead: 10 },
    { action: 'decline', button: 'Từ chối', status: 'Đã từ chối', daysAhead: 11 },
  ]) {
    test(`partner can ${scenario.action} and the customer sees the recorded decision`, async ({ page, request }, testInfo) => {
      const booking = await createPendingBooking(request, scenario.action, scenario.daysAhead)
      const reason = 'Nhà hàng hết bàn đúng khung giờ khách yêu cầu.'

      await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
      await signInPartner(page, SEED_PARTNER2_EMAIL)
      const card = page.locator('article.staff-reservation-card', { hasText: booking.code })
      await expect(card).toBeVisible()
      await card.getByRole('button', { name: scenario.button, exact: true }).click()

      if (scenario.action === 'decline') {
        const submit = page.getByRole('button', { name: 'Xác nhận từ chối', exact: true })
        const input = page.getByLabel('Lý do từ chối (bắt buộc)')
        await input.fill('   ')
        await submit.click()
        await expect(page.getByRole('alert')).toContainText('Vui lòng nhập lý do trước khi xác nhận.')
        await expect(card.getByRole('button', { name: 'Xác nhận', exact: true })).toBeVisible()
        await input.fill(reason)
        await submit.click()
      }

      await expect(card.locator('.staff-badge')).toHaveText(scenario.status)
      await card.getByRole('button', { name: 'Xem', exact: true }).click()
      const history = card.locator('.staff-history-box')
      await expect(history).toBeVisible()
      await expect(history).toContainText(scenario.status)
      await expect(history).toContainText('Khách đã gửi yêu cầu đặt bàn.')
      if (scenario.action === 'confirm') await expect(history).toContainText('Nhà hàng đã kiểm tra lại chỗ trống và xác nhận đặt bàn.')
      if (scenario.action === 'decline') await expect(history).toContainText(reason)
      const evidence = testInfo.outputPath(`uc-p06-${scenario.action}.png`)
      await card.screenshot({ path: evidence })
      await testInfo.attach(`uc-p06-${scenario.action}`, { path: evidence, contentType: 'image/png' })

      await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
      await signInCustomer(page, booking.email)
      await page.getByRole('button', { name: 'Lịch của tôi' }).click()
      const workspace = page.getByRole('dialog', { name: 'Trung tâm DineVina' })
      await expect(workspace.locator('li', { hasText: booking.code })).toContainText(scenario.status)
    })
  }
})
