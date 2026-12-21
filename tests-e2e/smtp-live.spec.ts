import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'
import { SEED_PARTNER_EMAIL, apiLogin, apiRegisterCustomer, signInPartner } from './support/auth'

// Explicit opt-in: sends a real email and targets only the dedicated localhost database.
test.skip(process.env.SMTP_LIVE_E2E !== '1', 'Requires explicit local SMTP live-test opt-in')

test('partner cancellation reaches Gmail SMTP for the selected customer', async ({ page, request }) => {
  const api = 'http://127.0.0.1:8000'
  const recipient = process.env.SMTP_LIVE_RECIPIENT
  if (!recipient) throw new Error('Set SMTP_LIVE_RECIPIENT to an inbox approved for this test')
  let date = ''
  let time = ''
  for (let offset = 2; offset < 20 && !time; offset += 1) {
    date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' })
      .format(new Date(Date.now() + offset * 86_400_000))
    const availability = await request.get(`${api}/api/venues/v-hcmc-001/availability?date=${date}&party_size=2`)
    expect(availability.ok()).toBeTruthy()
    const slots = (await availability.json()).slots as { time: string; status: string; is_blocked: boolean }[]
    time = slots.find((slot) => slot.status.toLowerCase() === 'available' && !slot.is_blocked)?.time ?? ''
  }
  expect(time).not.toBe('')
  const custAuth = await apiRegisterCustomer(request, recipient)
  const created = await request.post(`${api}/api/reservations`, {
    headers: { Authorization: `Bearer ${custAuth.access_token}` },
    data: {
      venue_id: 'v-hcmc-001', reserved_date: date, reserved_time: time, party_size: 2,
      customer_name: 'Khách kiểm thử SMTP', customer_phone: '0900000000', customer_email: recipient,
    },
  })
  expect(created.status()).toBe(201)
  const booking = await created.json() as { id: string; reservation_code: string }
  expect(booking.id).toMatch(/^[a-zA-Z0-9-]+$/)
  const partnerAuth = await apiLogin(request, SEED_PARTNER_EMAIL, undefined, 'partner')
  const confirmed = await request.post(`${api}/api/partner/reservations/${booking.id}/confirm`, {
    headers: { Authorization: `Bearer ${partnerAuth.access_token}` },
  })
  expect(confirmed.status()).toBe(200)

  await page.goto('http://127.0.0.1:5174/')
  await signInPartner(page, SEED_PARTNER_EMAIL)
  const card = page.locator('article.staff-reservation-card', { hasText: booking.reservation_code })
  await card.getByRole('button', { name: 'Hủy vận hành' }).click()
  await page.getByLabel('Lời nhắn gửi khách và lý do hủy (bắt buộc)')
    .fill('Đây là email kiểm thử DineVina: nhà hàng xin lỗi vì cần bảo trì.')
  await page.getByRole('button', { name: 'Xác nhận hủy đơn' }).click()
  await expect(card).toContainText('Nhà hàng hủy')

  await expect.poll(() => execFileSync('psql', [
    '-h', '/tmp', '-p', '55450', '-U', 'dinevina_local', '-d', 'dinevina_local', '-At', '-c',
    `SELECT status FROM cancellation_emails WHERE reservation_id = '${booking.id}'`,
  ], { encoding: 'utf8' }).trim(), { timeout: 60000, intervals: [1000, 2000, 5000] }).toBe('sent')
})
