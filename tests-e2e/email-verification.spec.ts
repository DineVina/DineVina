import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

test('customer verifies email before signing in', async ({ page, request }) => {
  const email = `verify-${randomUUID().slice(0, 8)}@example.test`
  const phone = `09${String(Math.floor(Math.random() * 100000000)).padStart(8, '0')}`
  await page.goto('/login/user')
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click()
  await page.getByLabel('Họ và tên', { exact: true }).fill('Khách kiểm thử')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Số điện thoại', { exact: true }).fill(phone)
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Password1')
  await page.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('Password1')
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('kiểm tra email')
  expect((await request.post('http://127.0.0.1:8000/api/auth/login', {
    data: { identifier: email, password: 'Password1', portal: 'web' },
  })).status()).toBe(401)
  const mailbox = await request.get(`http://127.0.0.1:8000/__test__/verification-token?email=${encodeURIComponent(email)}`)
  const { token } = await mailbox.json()
  await page.goto(`/xac-minh-email#token=${encodeURIComponent(token)}`)
  await page.getByRole('button', { name: 'Xác minh email' }).click()
  await expect(page.getByRole('status')).toContainText('Email đã được xác minh')
  expect(page.url()).not.toContain('token=')
  expect((await request.post('http://127.0.0.1:8000/api/auth/login', {
    data: { identifier: email, password: 'Password1', portal: 'web' },
  })).status()).toBe(200)
})
