import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const MISMATCH = 'Mật khẩu nhập lại chưa khớp.'
const MATCH = 'Mật khẩu đã khớp.'

const portals = [
  { name: 'khách hàng', url: 'http://127.0.0.1:5173/login/user', open: 'Đăng ký', submit: 'Tạo tài khoản', suffix: '', endpoint: '**/api/auth/register' },
  { name: 'đối tác', url: 'http://127.0.0.1:5174', open: 'Đăng ký ngay', submit: 'Tạo tài khoản đối tác', suffix: ' *', endpoint: '**/api/auth/partner/register' },
]

async function openRegister(page: Page, portal: (typeof portals)[number]) {
  await page.goto(portal.url, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: portal.open, exact: true }).click()
  return {
    password: page.getByLabel(`Mật khẩu${portal.suffix}`, { exact: true }),
    confirm: page.getByLabel(`Nhập lại mật khẩu${portal.suffix}`, { exact: true }),
  }
}

test.describe('kiểm tra mật khẩu nhập lại khi đăng ký (#224)', () => {
  for (const portal of portals) {
    test(`cổng ${portal.name} báo khớp hoặc chưa khớp ngay khi nhập`, async ({ page }) => {
      const { password, confirm } = await openRegister(page, portal)
      await password.fill('Matkhau2026')

      // Đang gõ đúng phần đầu thì chưa báo lỗi, rời ô khi còn thiếu mới báo.
      await confirm.pressSequentially('Matkhau')
      await expect(page.getByText(MISMATCH)).toHaveCount(0)
      await confirm.blur()
      await expect(page.getByText(MISMATCH)).toBeVisible()
      await expect(confirm).toHaveAttribute('aria-invalid', 'true')

      await confirm.fill('Matkhau2026')
      await expect(page.getByText(MATCH)).toBeVisible()
      await expect(page.getByText(MISMATCH)).toHaveCount(0)

      // Sửa lại ô mật khẩu đầu tiên cũng phải kiểm tra lại.
      await password.fill('Matkhau2027')
      await expect(page.getByText(MISMATCH)).toBeVisible()
      await expect(page.getByText(MATCH)).toHaveCount(0)
    })

    test(`cổng ${portal.name} không gửi đăng ký khi mật khẩu chưa khớp`, async ({ page }) => {
      let requests = 0
      await page.route(portal.endpoint, (route) => {
        requests += 1
        return route.abort()
      })
      const { password, confirm } = await openRegister(page, portal)
      const submit = page.getByRole('button', { name: portal.submit, exact: true })
      if (portal.suffix) {
        await page.getByLabel('Tên nhà hàng *').fill('Bếp kiểm thử')
        await page.getByLabel('Họ tên nhân sự được ủy quyền *').fill('Trần Thị Lan')
        await page.getByLabel('SĐT doanh nghiệp *').fill('0909123456')
        await page.getByLabel('Email doanh nghiệp *').fill('bep@example.test')
        await page.getByRole('checkbox').check()
      } else {
        await page.getByLabel('Họ và tên', { exact: true }).fill('Khách kiểm thử')
        await page.getByLabel('Email', { exact: true }).fill('khach@example.test')
        await page.getByLabel('Số điện thoại', { exact: true }).fill('0901234567')
      }
      await password.fill('Matkhau2026')
      await submit.click()
      await expect(page.getByText('Vui lòng nhập lại mật khẩu.')).toBeVisible()

      await confirm.fill('Matkhau2025')
      await submit.click()
      await expect(page.getByText(MISMATCH)).toBeVisible()
      expect(requests).toBe(0)

      await confirm.fill('Matkhau2026')
      await submit.click()
      await expect.poll(() => requests).toBe(1)
    })
  }

  test('thông báo xác minh email thẳng lề với tiêu đề hộp thoại', async ({ page }) => {
    await page.route('**/api/auth/register', (route) => route.fulfill({ status: 201, json: { verification_required: true } }))
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('tab', { name: 'Đăng ký' }).click()
    await dialog.getByLabel('Họ và tên', { exact: true }).fill('Khách kiểm thử')
    await dialog.getByLabel('Email', { exact: true }).fill('khach@example.test')
    await dialog.getByLabel('Số điện thoại', { exact: true }).fill('0901234567')
    await dialog.getByLabel('Mật khẩu', { exact: true }).fill('Matkhau2026')
    await dialog.getByLabel('Nhập lại mật khẩu', { exact: true }).fill('Matkhau2026')
    await dialog.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()

    const message = dialog.getByText('Hãy kiểm tra email và mở liên kết xác minh')
    await expect(message).toBeVisible()
    const [box, text, heading, link] = await Promise.all(
      [dialog, message, dialog.getByRole('heading', { level: 2 }), dialog.getByRole('link', { name: 'Gửi lại liên kết xác minh' })].map((item) => item.boundingBox()),
    )
    expect(Math.abs(text!.x - heading!.x)).toBeLessThanOrEqual(1)
    expect(box!.y + box!.height - (link!.y + link!.height)).toBeGreaterThanOrEqual(20)
  })
})
