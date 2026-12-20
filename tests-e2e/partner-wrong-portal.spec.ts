import { expect, test } from '@playwright/test'

const cases = [
  { role: 'administrator', title: 'Đây là tài khoản quản trị', link: 'Đến cổng quản trị', href: 'http://127.0.0.1:5175/login/admin' },
  { role: 'customer', title: 'Đây là tài khoản khách hàng', link: 'Đến /login/user', href: 'http://127.0.0.1:5173/login/user' },
  { role: undefined, title: 'Tài khoản không thuộc cổng đối tác', link: undefined, href: undefined },
]

for (const scenario of cases) {
  test(`partner login displays the correct message for ${scenario.role ?? 'an unknown role'}`, async ({ page }) => {
    await page.route('**/api/auth/login', async (route) => {
      await route.fulfill({ status: 403, json: { detail: { code: 'WRONG_PORTAL', email: 'user@example.com', role: scenario.role } } })
    })
    await page.goto('http://127.0.0.1:5174')
    await page.getByLabel('Email hoặc số điện thoại').fill('user@example.com')
    await page.getByLabel('Mật khẩu', { exact: true }).fill('Password1')
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await expect(page.getByText(scenario.title, { exact: true })).toBeVisible()
    if (scenario.link) {
      await expect(page.getByRole('link', { name: scenario.link })).toHaveAttribute('href', scenario.href!)
    } else {
      await expect(page.getByText('Đây là tài khoản khách hàng', { exact: true })).toHaveCount(0)
      await expect(page.getByText('Đây là tài khoản quản trị', { exact: true })).toHaveCount(0)
    }
  })
}
