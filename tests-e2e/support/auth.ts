import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'

// Sign-in helpers for the F1 account screens (#103). Until the real account
// backend lands, the UI keeps the demo session: the part of the email before
// "@" becomes the user id, and any password that passes form validation works.
export const DEMO_PASSWORD = 'Demo12345'

export async function signInCustomer(page: Page, email: string) {
  const dialog = page.getByRole('dialog', { name: /DineVina Passport/ })
  await dialog.getByLabel('Email', { exact: true }).fill(email)
  await dialog.getByLabel('Mật khẩu', { exact: true }).fill(DEMO_PASSWORD)
  await dialog.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
}

export async function expectPartnerSignIn(page: Page) {
  await expect(page.getByRole('heading', { name: 'Đăng nhập Partner Portal' })).toBeVisible()
}

export async function signInPartner(page: Page, userId: string) {
  await expectPartnerSignIn(page)
  await page.getByLabel('Email hoặc số điện thoại').fill(`${userId}@dinevina.test`)
  await page.getByLabel('Mật khẩu', { exact: true }).fill(DEMO_PASSWORD)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
}

/** Creates a partner session limited to the given venues, then reloads so the portal restores it. */
export async function signInPartnerWithVenues(page: Page, userId: string, venueIds: string[]) {
  await expectPartnerSignIn(page)
  await page.evaluate(async ({ userId, venueIds }) => {
    const response = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ user_id: userId, role: 'partner_staff', venue_ids: venueIds }),
    })
    const session = (await response.json()) as { access_token?: string }
    if (session.access_token) window.sessionStorage.setItem('dinevina:access-token', session.access_token)
  }, { userId, venueIds })
  await page.reload({ waitUntil: 'domcontentloaded' })
}

export async function expectAdminSignIn(page: Page) {
  await expect(page.getByRole('heading', { name: 'Đăng nhập quản trị' })).toBeVisible()
}

export async function signInAdmin(page: Page, userId: string) {
  await expectAdminSignIn(page)
  await page.getByLabel('Email quản trị').fill(`${userId}@dinevina.test`)
  await page.getByLabel('Mật khẩu', { exact: true }).fill(DEMO_PASSWORD)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
}
