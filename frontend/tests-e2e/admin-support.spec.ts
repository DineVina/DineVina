import { expect, test } from '@playwright/test'

test('admin can filter reservations and inspect the selected read-only history', async ({ page }) => {
  const booking = {
    id: 'reservation-1', reservation_code: 'DV-R-123', venue_id: 'v-hcmc-001',
    venue_name: 'Nhà hàng thử nghiệm', customer_id: 'customer-1', customer_name: 'An',
    customer_phone: '0900000000', reserved_date: '2026-12-19', reserved_time: '19:00',
    party_size: 2, special_requests: '', status: 'Confirmed', response_deadline: null,
    cancellation_deadline: null, status_history: [{
      id: 'history-1', from_state: null, to_state: 'Confirmed', actor_id: 'partner-1',
      actor_role: 'partner_staff', reason: '', created_at: '2026-12-18T10:00:00Z',
    }],
  }
  await page.route('**/api/admin/reservations/support?*', async (route) => {
    await route.fulfill({ json: { total: 1, page: 1, page_size: 15, items: [booking] } })
  })
  await page.route('**/api/admin/reservations/reservation-1', async (route) => {
    await route.fulfill({ json: booking })
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await page.getByLabel('Trải nghiệm với vai trò').selectOption('admin')
  await page.getByRole('button', { name: 'Đăng nhập bản demo' }).click()
  await page.getByRole('button', { name: 'Lịch của tôi' }).click()
  const workspace = page.getByRole('dialog', { name: 'Trung tâm DineVina' })
  await expect(workspace.getByRole('heading', { name: 'Kết quả (1)' })).toBeVisible()
  await workspace.getByLabel('Tìm theo mã đơn, mã khách hàng hoặc tên khách').fill('DV-R-123')
  const request = page.waitForRequest((req) => req.url().includes('/api/admin/reservations/support?') && new URL(req.url()).searchParams.get('q') === 'DV-R-123')
  await workspace.getByRole('button', { name: 'Tra cứu', exact: true }).click()
  await request
  await workspace.getByRole('button', { name: 'Xem nhật ký DV-R-123' }).click()
  await expect(workspace.getByRole('complementary', { name: 'Chi tiết kiểm toán đặt bàn' })).toContainText('Lịch sử trạng thái bất biến')
  await expect(workspace.getByRole('button', { name: 'Xem nhật ký DV-R-123' })).toHaveAttribute('aria-pressed', 'true')
})
