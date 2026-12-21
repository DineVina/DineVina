import { expect, test } from '@playwright/test'
import {
  SEED_CUSTOMER_EMAIL,
  expectAdminSignIn,
  expectPartnerSignIn,
  signInCustomer,
} from './support/auth'

const API_URL = 'http://127.0.0.1:8000'

test.describe('Cross-origin portal isolation', () => {
  test('customer, partner, and admin portals isolate storage and reject cross-portal API requests', async ({ page }) => {
    // 1. Customer origin (:5173)
    await page.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await expect(page.getByLabel('Trải nghiệm với vai trò')).toHaveCount(0)
    await signInCustomer(page, SEED_CUSTOMER_EMAIL)
    await expect(page.getByRole('button', { name: 'Lịch của tôi' })).toBeVisible()

    const webToken = await page.evaluate(() => window.sessionStorage.getItem('dinevina:access-token'))
    expect(webToken).toBeTruthy()

    const webProbes = await page.evaluate(async (api) => {
      const partnerRes = await fetch(`${api}/api/partner/reservations`)
      const adminRes = await fetch(`${api}/api/admin/reservations/support`)
      const demoPost = await fetch(`${api}/api/auth/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'attacker', role: 'administrator' }),
      })
      return [partnerRes.status, adminRes.status, demoPost.status]
    }, API_URL)
    expect(webProbes).toEqual([403, 403, 405])

    // 2. Partner origin (:5174) does not inherit Customer token and is blocked from Admin & Customer endpoints
    await page.goto('http://127.0.0.1:5174', { waitUntil: 'domcontentloaded' })
    expect(await page.evaluate(() => window.sessionStorage.getItem('dinevina:access-token'))).toBeNull()
    await expectPartnerSignIn(page)

    const partnerProbes = await page.evaluate(async (api) => {
      const adminRes = await fetch(`${api}/api/admin/reservations/support`)
      const custRes = await fetch(`${api}/api/reservations`)
      return [adminRes.status, custRes.status]
    }, API_URL)
    expect(partnerProbes).toEqual([403, 403])

    // 3. Admin origin (:5175) does not inherit tokens and is blocked from Customer & Partner endpoints
    await page.goto('http://127.0.0.1:5175', { waitUntil: 'domcontentloaded' })
    expect(await page.evaluate(() => window.sessionStorage.getItem('dinevina:access-token'))).toBeNull()
    await expectAdminSignIn(page)

    const adminProbes = await page.evaluate(async (api) => {
      const custRes = await fetch(`${api}/api/reservations`)
      const partnerRes = await fetch(`${api}/api/partner/reservations`)
      const partnerDashRes = await fetch(`${api}/api/partner/venues/v-hcmc-001/dashboard`)
      const demoPost = await fetch(`${api}/api/auth/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'cust-1', role: 'customer' }),
      })
      return [custRes.status, partnerRes.status, partnerDashRes.status, demoPost.status]
    }, API_URL)
    expect(adminProbes).toEqual([403, 403, 403, 405])
  })
})
