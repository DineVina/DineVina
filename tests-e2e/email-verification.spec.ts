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

test('customer registration distinguishes phone conflict and email delivery failure', async ({ page }) => {
  await page.route('**/api/auth/register', async (route) => {
    const body = route.request().postDataJSON() as { phone?: string }
    if (body.phone === '0901111222') {
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ detail: { code: 'PHONE_TAKEN', message: 'Số điện thoại đã được đăng ký.' } }),
      })
      return
    }
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ detail: { code: 'VERIFICATION_DELIVERY_FAILED', message: 'Không gửi được email xác minh.' } }),
    })
  })

  await page.goto('/login/user')
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click()
  await page.getByLabel('Họ và tên', { exact: true }).fill('Khách trùng SĐT')
  await page.getByLabel('Email', { exact: true }).fill(`phone-${randomUUID().slice(0, 8)}@example.test`)
  await page.getByLabel('Số điện thoại', { exact: true }).fill('0901111222')
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Password1')
  await page.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('Password1')
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()

  await expect(page.getByText('Số điện thoại này đã có tài khoản. Hãy đăng nhập hoặc dùng số khác.')).toBeVisible()
  await expect(page.getByLabel('Số điện thoại', { exact: true })).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByLabel('Email', { exact: true })).not.toHaveAttribute('aria-invalid', 'true')

  await page.getByLabel('Số điện thoại', { exact: true }).fill('0903333444')
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()

  await expect(page.getByRole('alert')).toContainText('Không gửi được email xác minh')
  await expect(page.getByLabel('Nhập lại mật khẩu', { exact: true })).not.toHaveAttribute('aria-invalid', 'true')
})

test('partner portal shows resend link and surfaces phone conflict and SMTP failure accurately', async ({ page }) => {
  await page.route('**/api/auth/partner/register', async (route) => {
    const body = route.request().postDataJSON() as { phone?: string }
    if (body.phone === '0905555666') {
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ detail: { code: 'PHONE_TAKEN', message: 'Số điện thoại đã được đăng ký.' } }),
      })
      return
    }
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ detail: { code: 'VERIFICATION_DELIVERY_FAILED', message: 'Không gửi được email xác minh.' } }),
    })
  })

  await page.goto('http://127.0.0.1:5174')
  await expect(page.getByRole('link', { name: 'Gửi lại email xác minh' })).toHaveAttribute('href', /\/xac-minh-email$/)

  await page.getByRole('button', { name: 'Đăng ký ngay', exact: true }).click()
  await page.getByLabel('Tên nhà hàng *', { exact: true }).fill('Bếp Kiểm Thử')
  await page.getByLabel('Họ tên nhân sự được ủy quyền *', { exact: true }).fill('Trần Kiểm Thử')
  await page.getByLabel('SĐT doanh nghiệp *', { exact: true }).fill('0905555666')
  await page.getByLabel('Email doanh nghiệp *', { exact: true }).fill(`partner-${randomUUID().slice(0, 8)}@example.test`)
  await page.getByLabel('Mật khẩu *', { exact: true }).fill('Password1')
  await page.getByLabel('Nhập lại mật khẩu *', { exact: true }).fill('Password1')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Tạo tài khoản đối tác', exact: true }).click()

  await expect(page.getByText('Số điện thoại này đã có tài khoản. Hãy đăng nhập hoặc dùng SĐT khác.')).toBeVisible()
  await expect(page.getByLabel('SĐT doanh nghiệp *', { exact: true })).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByLabel('Email doanh nghiệp *', { exact: true })).not.toHaveAttribute('aria-invalid', 'true')

  await page.getByLabel('SĐT doanh nghiệp *', { exact: true }).fill('0907777888')
  await page.getByRole('button', { name: 'Tạo tài khoản đối tác', exact: true }).click()

  await expect(page.getByRole('alert')).toContainText('Không gửi được email xác minh')
  await expect(page.getByRole('alert')).not.toContainText('Hệ thống lưu trữ tạm thời không phản hồi')
})

test('customer login links to resend verification page without invalid-link alert', async ({ page }) => {
  await page.goto('/login/user')
  await page.getByRole('link', { name: 'Gửi lại email xác minh' }).click()
  await expect(page).toHaveURL(/\/xac-minh-email$/)
  await expect(page.getByText('Nhập email đã đăng ký để nhận lại liên kết xác minh.')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)

  await page.getByLabel('Email', { exact: true }).fill('pending-user@example.test')
  await page.getByRole('button', { name: 'Gửi lại liên kết' }).click()
  await expect(page.getByRole('status')).toContainText('Nếu tài khoản cần xác minh, email sẽ được gửi lại.')
})
