import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import {
  SEED_PARTNER2_EMAIL,
  apiRegisterCustomer,
  expectPartnerSignIn,
  signInCustomer,
  signInPartner,
} from './support/auth'

const PARTNER_URL = 'http://127.0.0.1:5174'
const WEB_URL = 'http://127.0.0.1:5173'

const futureDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' })
  .format(new Date(Date.now() + 3 * 86_400_000))

test.describe('Partner Portal & RBAC', () => {
  test('partner checks RBAC probes, rejects foreign venue access, confirms a booking, and signs out', async ({ page, request }) => {
    const customerEmail = `partner-e2e-${randomUUID().slice(0, 8)}@example.test`
    const customerAuth = await apiRegisterCustomer(request, customerEmail)
    const created = await request.post('http://127.0.0.1:8000/api/reservations', {
      headers: { Authorization: `Bearer ${customerAuth.access_token}` },
      data: {
        venue_id: 'v-hcmc-003',
        reserved_date: futureDate,
        reserved_time: '19:00',
        party_size: 2,
        customer_name: 'Khách E2E Partner',
        customer_phone: '0909555111',
        special_requests: `Note ${customerAuth.user_id}`,
      },
    })
    expect(created.status()).toBe(201)
    const booking = await created.json()

    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    // Seeded partner2 only owns v-hcmc-003 in DB memberships
    await signInPartner(page, SEED_PARTNER2_EMAIL)
    await expect(page.getByRole('heading', { name: 'Điều phối vận hành nhà hàng' })).toBeVisible()
    const sidebarName = page.getByRole('complementary', { name: 'Điều hướng cổng đối tác' }).locator('.pv2-user-text b')
    const staffName = page.locator('.staff-subtitle b').first()
    await expect(sidebarName).toHaveText('Quản lý Nhà hàng 02')
    await expect(staffName).toHaveText('Quản lý Nhà hàng 02')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(sidebarName).toHaveText('Quản lý Nhà hàng 02')
    await expect(staffName).toHaveText('Quản lý Nhà hàng 02')

    // Verify RBAC probes in PartnerScopePanel
    await page.getByText('Kiểm tra phân quyền nâng cao').click()
    await page.getByRole('button', { name: 'Thử gọi Admin API (403)' }).click()
    await expect(page.locator('.staff-probe-result')).toContainText('HTTP 403')
    await expect(page.locator('.staff-probe-result')).toContainText('FORBIDDEN_ROLE')

    await page.getByRole('button', { name: 'Thử xem quán ngoài quyền (403)' }).click()
    await expect(page.locator('.staff-probe-result')).toContainText('HTTP 403')
    await expect(page.locator('.staff-probe-result')).toContainText('FORBIDDEN_VENUE')

    // Venue scope is read-only and limited to the partner's own memberships
    await expect(page.locator('.staff-scope-chip')).toHaveCount(1)
    await expect(page.locator('button.staff-scope-chip')).toHaveCount(0)
    const venueFilter = page.getByLabel('Lọc theo nhà hàng')
    await expect(venueFilter.locator('option[value="v-hcmc-003"]')).toHaveCount(1)
    await expect(venueFilter.locator('option[value="v-hcmc-001"]')).toHaveCount(0)
    await expect(venueFilter.locator('option[value="v-hcmc-002"]')).toHaveCount(0)

    // Confirm the newly created customer reservation
    const card = page.locator('article.staff-reservation-card', { hasText: booking.reservation_code })
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: 'Xác nhận' }).click()
    await expect(card).toContainText('Đã xác nhận')

    // Sign out clears token and returns to partner login card
    await page.getByRole('button', { name: 'Đăng xuất' }).click()
    await expectPartnerSignIn(page)
    const tokenAfterLogout = await page.evaluate(() => window.sessionStorage.getItem('dinevina:access-token'))
    expect(tokenAfterLogout).toBeNull()

    // Customer checks their own booking on the Web origin and sees Confirmed status
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await signInCustomer(page, customerEmail)
    await page.getByRole('button', { name: 'Lịch của tôi' }).click()
    const workspace = page.getByRole('dialog', { name: 'Trung tâm DineVina' })
    await expect(workspace.locator('li', { hasText: booking.reservation_code })).toContainText('Đã xác nhận')
  })
})
