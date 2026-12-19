import { expect, test } from '@playwright/test'

test.describe('Cross-origin portal isolation', () => {
  test('customer, partner, and admin portals maintain isolated origins and enforce backend portal boundaries', async ({ page }) => {
    await page.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await expect(page.getByLabel('Trải nghiệm với vai trò')).toHaveCount(0)
    await page.getByRole('button', { name: 'Đăng nhập bản demo' }).click()
    await expect(page.getByRole('button', { name: 'Lịch của tôi' })).toBeVisible()

    const webToken = await page.evaluate(() => window.sessionStorage.getItem('dinevina:access-token'))
    expect(webToken).toBeTruthy()

    // Customer browser origin must be blocked from accessing partner/admin endpoints via API.
    const blockedPartnerStatus = await page.evaluate(async () => {
      const res = await fetch('http://127.0.0.1:8000/api/partner/reservations', {
        headers: { 'X-User-Id': 'partner-001', 'X-User-Role': 'partner_staff', 'X-Partner-Venues': 'v-hcmc-001' },
      })
      return res.status
    })
    expect(blockedPartnerStatus).toBe(403)

    // Navigating to Partner & Admin origins does not inherit Customer sessionStorage token.
    await page.goto('http://127.0.0.1:5174', { waitUntil: 'domcontentloaded' })
    const partnerToken = await page.evaluate(() => window.sessionStorage.getItem('dinevina:access-token'))
    expect(partnerToken).toBeNull()
    await expect(page.getByRole('heading', { name: 'Đăng nhập Cổng đối tác' })).toBeVisible()

    await page.goto('http://127.0.0.1:5175', { waitUntil: 'domcontentloaded' })
    const adminToken = await page.evaluate(() => window.sessionStorage.getItem('dinevina:access-token'))
    expect(adminToken).toBeNull()
    await expect(page.getByRole('heading', { name: 'Đăng nhập Cổng quản trị' })).toBeVisible()
  })
})
