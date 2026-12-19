import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

const PARTNER_URL = 'http://127.0.0.1:5174'
const WEB_URL = 'http://127.0.0.1:5173'

const futureDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' })
  .format(new Date(Date.now() + 3 * 86_400_000))

test.describe('Partner Portal & RBAC', () => {
  test('partner checks RBAC probes, rejects foreign venue access, confirms a booking, and signs out', async ({ page, request }) => {
    const customerEmail = `partner-e2e-${randomUUID()}@example.test`
    const customerId = `e2e-cust-${randomUUID().slice(0, 8)}`
    const created = await request.post('http://127.0.0.1:8000/api/reservations', {
      headers: { 'X-User-Id': customerId, 'X-User-Role': 'customer' },
      data: {
        venue_id: 'v-hcmc-001',
        reserved_date: futureDate,
        reserved_time: '19:00',
        party_size: 2,
        customer_name: 'Khách E2E Partner',
        customer_phone: '0909555111',
        special_requests: `Note ${customerId}`,
      },
    })
    expect(created.status()).toBe(201)
    const booking = await created.json()

    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: 'Đăng nhập Cổng đối tác' })).toBeVisible()
    await page.getByLabel('Mã nhân viên đối tác').fill('partner-e2e-01')

    // Uncheck v-hcmc-002 so partner only owns v-hcmc-001
    const v2Checkbox = page.locator('.portal-venue-checks label', { hasText: 'v-hcmc-002' }).locator('input[type="checkbox"]')
    if (await v2Checkbox.isChecked()) {
      await v2Checkbox.uncheck()
    }
    await page.getByRole('button', { name: 'Đăng nhập cổng đối tác' }).click()
    await expect(page.getByRole('heading', { name: 'Điều phối vận hành nhà hàng' })).toBeVisible()

    // Verify RBAC probes in PartnerScopePanel
    await page.getByText('Kiểm tra phân quyền nâng cao').click()
    await page.getByRole('button', { name: 'Thử gọi bằng quyền Thực khách (403)' }).click()
    await expect(page.locator('.staff-probe-result')).toContainText('HTTP 403')
    await expect(page.locator('.staff-probe-result')).toContainText('FORBIDDEN_ROLE')

    await page.getByRole('button', { name: 'Thử xem quán ngoài quyền (403)' }).click()
    await expect(page.locator('.staff-probe-result')).toContainText('HTTP 403')
    await expect(page.locator('.staff-probe-result')).toContainText('FORBIDDEN_VENUE')

    // Filtering by out-of-scope venue shows 403 error, then resetting restores queue
    await page.getByLabel('Lọc theo nhà hàng').selectOption('v-hcmc-002')
    await expect(page.getByRole('alert')).toContainText('không có quyền quản lý nhà hàng này')
    await page.getByLabel('Lọc theo nhà hàng').selectOption('')

    // Confirm the newly created customer reservation
    const card = page.locator('article.staff-reservation-card', { hasText: booking.reservation_code })
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: 'Xác nhận' }).click()
    await expect(card).toContainText('Đã xác nhận')

    // Sign out clears token and returns to partner login card
    await page.getByRole('button', { name: 'Đăng xuất' }).click()
    await expect(page.getByRole('heading', { name: 'Đăng nhập Cổng đối tác' })).toBeVisible()
    const tokenAfterLogout = await page.evaluate(() => window.sessionStorage.getItem('dinevina:access-token'))
    expect(tokenAfterLogout).toBeNull()

    // Customer checks their own booking on the Web origin and sees Confirmed status
    await page.addInitScript(({ email, cid }) => {
      localStorage.setItem(`dinevina:demo-customer:${email}`, cid)
    }, { email: customerEmail, cid: customerId })
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await page.getByLabel('Email', { exact: true }).fill(customerEmail)
    await page.getByRole('button', { name: 'Đăng nhập bản demo' }).click()
    await page.getByRole('button', { name: 'Lịch của tôi' }).click()
    const workspace = page.getByRole('dialog', { name: 'Trung tâm DineVina' })
    await expect(workspace.locator('li', { hasText: booking.reservation_code })).toContainText('Đã xác nhận')
  })
})
