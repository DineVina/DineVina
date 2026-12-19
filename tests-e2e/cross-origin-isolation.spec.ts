import { expect, test } from '@playwright/test'

const API_URL = 'http://127.0.0.1:8000'

test.describe('Cross-origin portal isolation', () => {
  test('customer, partner, and admin portals isolate storage and reject cross-portal API requests', async ({ page }) => {
    // 1. Customer origin (:5173)
    await page.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await expect(page.getByLabel('Trải nghiệm với vai trò')).toHaveCount(0)
    await page.getByRole('button', { name: 'Đăng nhập bản demo' }).click()
    await expect(page.getByRole('button', { name: 'Lịch của tôi' })).toBeVisible()

    const webToken = await page.evaluate(() => window.sessionStorage.getItem('dinevina:access-token'))
    expect(webToken).toBeTruthy()

    const webProbes = await page.evaluate(async (api) => {
      const partnerRes = await fetch(`${api}/api/partner/reservations`, {
        headers: { 'X-User-Id': 'partner-001', 'X-User-Role': 'partner_staff', 'X-Partner-Venues': 'v-hcmc-001' },
      })
      const adminRes = await fetch(`${api}/api/admin/reservations/support`, {
        headers: { 'X-User-Id': 'admin-001', 'X-User-Role': 'administrator' },
      })
      const mintAdmin = await fetch(`${api}/api/auth/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'attacker', role: 'administrator' }),
      })
      return [partnerRes.status, adminRes.status, mintAdmin.status]
    }, API_URL)
    expect(webProbes).toEqual([403, 403, 403])

    // 2. Partner origin (:5174) does not inherit Customer token and is blocked from Admin & Customer endpoints
    await page.goto('http://127.0.0.1:5174', { waitUntil: 'domcontentloaded' })
    expect(await page.evaluate(() => window.sessionStorage.getItem('dinevina:access-token'))).toBeNull()
    await expect(page.getByRole('heading', { name: 'Đăng nhập Cổng đối tác' })).toBeVisible()

    const partnerProbes = await page.evaluate(async (api) => {
      const adminRes = await fetch(`${api}/api/admin/reservations/support`, {
        headers: { 'X-User-Id': 'admin-001', 'X-User-Role': 'administrator' },
      })
      const custRes = await fetch(`${api}/api/reservations`, {
        headers: { 'X-User-Id': 'cust-demo-01', 'X-User-Role': 'customer' },
      })
      return [adminRes.status, custRes.status]
    }, API_URL)
    expect(partnerProbes).toEqual([403, 403])

    // 3. Admin origin (:5175) does not inherit tokens and is blocked from Customer booking endpoints
    await page.goto('http://127.0.0.1:5175', { waitUntil: 'domcontentloaded' })
    expect(await page.evaluate(() => window.sessionStorage.getItem('dinevina:access-token'))).toBeNull()
    await expect(page.getByRole('heading', { name: 'Đăng nhập Cổng quản trị' })).toBeVisible()

    const adminProbes = await page.evaluate(async (api) => {
      const custRes = await fetch(`${api}/api/reservations`, {
        headers: { 'X-User-Id': 'cust-demo-01', 'X-User-Role': 'customer' },
      })
      const mintCust = await fetch(`${api}/api/auth/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'cust-1', role: 'customer' }),
      })
      return [custRes.status, mintCust.status]
    }, API_URL)
    expect(adminProbes).toEqual([403, 403])
  })
})
