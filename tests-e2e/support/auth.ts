import { expect } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'

export const API_URL = process.env.E2E_API_URL ?? 'http://127.0.0.1:8000'
export const SEED_PASSWORD = process.env.E2E_SEED_PASSWORD ?? 'Demo12345'
export const SEED_CUSTOMER_EMAIL = 'minhanh@dinevina.vn'
export const SEED_PARTNER_EMAIL = 'partner@dinevina.vn'
export const SEED_PARTNER2_EMAIL = 'partner2@dinevina.vn'
export const SEED_ADMIN_EMAIL = 'admin@dinevina.vn'

function randomVnPhone(): string {
  const num = Math.floor(100000000 + Math.random() * 899999999)
  return `0${num}`
}

export async function apiLogin(
  request: APIRequestContext,
  identifier: string,
  password = SEED_PASSWORD,
  portal?: 'web' | 'partner' | 'admin',
): Promise<{ access_token: string; user_id: string; role: string; owned_venue_ids: string[] }> {
  const res = await request.post(`${API_URL}/api/auth/login`, {
    data: { identifier, password, portal },
  })
  expect(res.ok(), `login failed for ${identifier}: ${res.status()} ${await res.text()}`).toBeTruthy()
  return await res.json()
}

export async function apiRegisterCustomer(
  request: APIRequestContext,
  email: string,
  options?: { name?: string; phone?: string; password?: string },
): Promise<{ access_token: string; user_id: string; email: string }> {
  const res = await request.post(`${API_URL}/api/auth/register`, {
    data: {
      name: options?.name ?? 'Khách E2E',
      email,
      phone: options?.phone ?? randomVnPhone(),
      password: options?.password ?? SEED_PASSWORD,
    },
  })
  if (res.status() === 409) {
    const loggedIn = await apiLogin(request, email, options?.password ?? SEED_PASSWORD, 'web')
    return { access_token: loggedIn.access_token, user_id: loggedIn.user_id, email }
  }
  expect(res.status(), `register failed for ${email}: ${await res.text()}`).toBe(201)
  const mailbox = await request.get(`${API_URL}/__test__/verification-token?email=${encodeURIComponent(email)}`)
  expect(mailbox.ok()).toBeTruthy()
  const { token } = await mailbox.json()
  expect((await request.post(`${API_URL}/api/auth/verify-email`, { data: { token } })).ok()).toBeTruthy()
  const loggedIn = await apiLogin(request, email, options?.password ?? SEED_PASSWORD, 'web')
  return { access_token: loggedIn.access_token, user_id: loggedIn.user_id, email }
}

export async function signInCustomer(page: Page, email: string, password = SEED_PASSWORD) {
  const dialog = page.getByRole('dialog', { name: /DineVina Passport/ })
  await dialog.getByLabel('Email', { exact: true }).fill(email)
  await dialog.getByLabel('Mật khẩu', { exact: true }).fill(password)
  await dialog.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
}

export async function expectPartnerSignIn(page: Page) {
  await expect(page.getByRole('heading', { name: 'Đăng nhập Partner Portal' })).toBeVisible()
}

export async function signInPartner(
  page: Page,
  email = SEED_PARTNER_EMAIL,
  password = SEED_PASSWORD,
) {
  await expectPartnerSignIn(page)
  const targetEmail = email.includes('@') ? email : SEED_PARTNER_EMAIL
  await page.getByLabel('Email hoặc số điện thoại').fill(targetEmail)
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
}

export async function expectAdminSignIn(page: Page) {
  await expect(page.getByRole('heading', { name: 'Đăng nhập quản trị' })).toBeVisible()
}

export async function signInAdmin(
  page: Page,
  email = SEED_ADMIN_EMAIL,
  password = SEED_PASSWORD,
) {
  await expectAdminSignIn(page)
  const targetEmail = email.includes('@') ? email : SEED_ADMIN_EMAIL
  await page.getByLabel('Email quản trị').fill(targetEmail)
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
}
