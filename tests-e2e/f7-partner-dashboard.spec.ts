import { expect, test } from '@playwright/test'

const PARTNER_URL = 'http://127.0.0.1:5174'
const API_URL = 'http://127.0.0.1:8000'

function formatIsoVn(daysAhead: number): string {
  const now = new Date()
  const vnDateStr = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
  }).format(now)
  const [y, m, d] = vnDateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + daysAhead))
  return dt.toISOString().slice(0, 10)
}

function openFutureIso(daysAhead: number): string {
  for (let offset = daysAhead; offset < daysAhead + 7; offset += 1) {
    const iso = formatIsoVn(offset)
    const day = new Date(`${iso}T00:00:00Z`).getUTCDay()
    if (day !== 1) return iso
  }
  return formatIsoVn(daysAhead)
}

test.describe('F7 Availability & Partner Portal', () => {
  test('partner signs in on dedicated portal and navigates F5 queue & F7 dashboard', async ({ page }) => {
    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })

    await expect(page.getByRole('heading', { name: 'Đăng nhập Cổng đối tác' })).toBeVisible()
    await page.getByLabel('Mã nhân viên đối tác').fill('partner-demo')
    await page.getByRole('button', { name: 'Đăng nhập cổng đối tác' }).click()

    await expect(page.getByRole('heading', { name: 'Điều phối vận hành nhà hàng' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Hàng chờ & xử lý đặt bàn' })).toBeVisible()

    await page.getByRole('tab', { name: 'Lịch mở cửa & Tổng quan' }).click()
    await expect(page.locator('.f7-summary-grid').getByText('Chờ xác nhận', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Yêu cầu đặt bàn' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Yêu cầu đặt tiệc' })).toBeVisible()
    await expect(page.getByText(/DVF7|DVF70001/).first()).toBeVisible()

    await page.getByRole('tab', { name: 'Giờ & sức chứa' }).click()
    await expect(page.getByRole('heading', { name: 'Giờ mở cửa & sức chứa' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Khung giờ khóa' })).toBeVisible()
    await expect(page.locator('.f7-capacity input')).toHaveValue(/\d+/)
    await expect(page.getByText('Thứ 2')).toBeVisible()
    await expect(page.getByText('Chủ nhật')).toBeVisible()
  })

  test('UC-P04 partner persists hours, capacity, blocked slots across reload and enforces F5 booking', async ({
    page,
    request,
  }) => {
    const testDate = openFutureIso(10)
    const tomorrowDate = formatIsoVn(1)

    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await page.getByLabel('Mã nhân viên đối tác').fill('partner-demo')
    await page.getByRole('button', { name: 'Đăng nhập cổng đối tác' }).click()

    await page.getByRole('tab', { name: 'Lịch mở cửa & Tổng quan' }).click()
    await page.getByRole('tab', { name: 'Giờ & sức chứa' }).click()

    await expect(page.getByText(/Phiên bản #\d+/)).toBeVisible()
    await expect(page.getByText(/Cập nhật gần nhất:/)).toBeVisible()

    const capacityInput = page.locator('.f7-capacity input')
    await capacityInput.fill('22')
    await page.getByLabel('Giờ mở cửa Thứ 3').selectOption('10:30')
    await page.getByLabel('Giờ đóng cửa Thứ 3').selectOption('21:30')
    await page.getByRole('button', { name: 'Lưu cấu hình' }).click()
    await expect(page.getByText(/Đã lưu cấu hình giờ mở cửa và sức chứa/)).toBeVisible()

    // Reload and verify PostgreSQL/DB persistence
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByRole('tab', { name: 'Lịch mở cửa & Tổng quan' }).click()
    await page.getByRole('tab', { name: 'Giờ & sức chứa' }).click()
    await expect(page.locator('.f7-capacity input')).toHaveValue('22')
    await expect(page.getByLabel('Giờ mở cửa Thứ 3')).toHaveValue('10:30')
    await expect(page.getByLabel('Giờ đóng cửa Thứ 3')).toHaveValue('21:30')

    // Confirmed reservation conflict (seeded DVF70002 is Confirmed at 18:00 tomorrow)
    await page.getByLabel('Ngày khóa').fill(tomorrowDate)
    await page.getByLabel('Giờ bắt đầu').selectOption('18:00')
    await page.getByLabel('Giờ kết thúc').selectOption('19:00')
    await page.getByLabel('Lý do khóa').fill('E2E conflict check')
    await page.getByRole('button', { name: 'Khóa khung giờ' }).click()
    await expect(page.locator('.f7-conflict-box')).toContainText('DVF70002')
    await expect(page.getByRole('button', { name: /Mở Xử lý đặt bàn/ })).toBeVisible()

    // Create valid future blocked slot
    await page.getByLabel('Ngày khóa').fill(testDate)
    await page.getByLabel('Giờ bắt đầu').selectOption('18:00')
    await page.getByLabel('Giờ kết thúc').selectOption('19:00')
    await page.getByLabel('Lý do khóa').fill('E2E Private Maintenance')
    await page.getByRole('button', { name: 'Khóa khung giờ' }).click()
    await expect(page.getByText('Đã khóa khung giờ.')).toBeVisible()
    await expect(page.locator('.f7-block-list')).toContainText('E2E Private Maintenance')

    // Verify public availability & F5 booking enforcement
    const availRes = await request.get(
      `${API_URL}/api/venues/v-hcmc-001/availability?date=${testDate}&party_size=2`,
    )
    expect(availRes.ok()).toBeTruthy()
    const availBody = await availRes.json()
    const slot1800 = availBody.slots.find((s: { time: string }) => s.time === '18:00')
    expect(slot1800.status).toBe('Blocked')
    expect(slot1800.is_blocked).toBe(true)

    const blockedBookRes = await request.post(`${API_URL}/api/reservations`, {
      headers: { 'X-User-Id': 'e2e-cust-f7', 'X-User-Role': 'customer' },
      data: {
        venue_id: 'v-hcmc-001',
        reserved_date: testDate,
        reserved_time: '18:00',
        party_size: 2,
        customer_name: 'E2E Guest',
        customer_phone: '0901234567',
      },
    })
    expect(blockedBookRes.status()).toBe(409)
    const blockedBookBody = await blockedBookRes.json()
    expect(blockedBookBody.detail.code).toBe('SLOT_BLOCKED')

    // Check 360px mobile usability without horizontal overflow
    await page.setViewportSize({ width: 360, height: 780 })
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(overflow).toBe(false)
    await page.setViewportSize({ width: 1280, height: 800 })

    // Cancel created block and verify cancelled audit history toggle + persistence
    const blockCard = page.locator('.f7-block-list article', {
      hasText: 'E2E Private Maintenance',
    })
    await blockCard.getByRole('button', { name: 'Hủy khóa' }).click()
    await expect(page.getByText('Đã hủy khung giờ khóa.')).toBeVisible()

    await page.getByLabel(/Hiện lịch sử khung giờ đã hủy/).check()
    await expect(page.locator('.f7-block-list')).toContainText('E2E Private Maintenance')
    await expect(page.locator('.f7-block-list')).toContainText('Đã hủy')

    // Restore default seeded settings for clean state
    await page.locator('.f7-capacity input').fill('24')
    await page.getByLabel('Giờ mở cửa Thứ 3').selectOption('10:00')
    await page.getByLabel('Giờ đóng cửa Thứ 3').selectOption('22:00')
    await page.getByRole('button', { name: 'Lưu cấu hình' }).click()
    await expect(page.getByText(/Đã lưu cấu hình giờ mở cửa và sức chứa/)).toBeVisible()
  })

  test('UC-P04 Case 3: conflicts, capacity reduction, concurrent stale revision, 360px, and admin read-only', async ({
    browser,
    request,
  }) => {
    const tomorrowDate = formatIsoVn(1)
    const context = await browser.newContext()
    const page1 = await context.newPage()
    const page2 = await context.newPage()

    // Sign in on tab 1 (sets shared HttpOnly session cookie in context)
    await page1.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await page1.getByLabel('Mã nhân viên đối tác').fill('partner-demo')
    await page1.getByRole('button', { name: 'Đăng nhập cổng đối tác' }).click()
    await page1.getByRole('tab', { name: 'Lịch mở cửa & Tổng quan' }).click()
    await page1.getByRole('tab', { name: 'Giờ & sức chứa' }).click()
    await expect(page1.getByText(/Phiên bản #\d+/)).toBeVisible()

    // Open tab 2 with same initial revision before tab 1 mutates
    await page2.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await page2.getByRole('tab', { name: 'Lịch mở cửa & Tổng quan' }).click()
    await page2.getByRole('tab', { name: 'Giờ & sức chứa' }).click()
    await expect(page2.getByText(/Phiên bản #\d+/)).toBeVisible()

    // 1. Confirmed reservation conflict (409 CONFIRMED_RESERVATION_CONFLICT with DVF70002)
    await page1.getByLabel('Ngày khóa').fill(tomorrowDate)
    await page1.getByLabel('Giờ bắt đầu').selectOption('18:00')
    await page1.getByLabel('Giờ kết thúc').selectOption('19:00')
    await page1.getByLabel('Lý do khóa').fill('Case 3 conflict check')
    await page1.getByRole('button', { name: 'Khóa khung giờ' }).click()
    await expect(page1.locator('.f7-conflict-box')).toContainText('DVF70002')
    await expect(page1.getByRole('button', { name: /Mở Xử lý đặt bàn/ })).toBeVisible()

    // 2. Capacity reduction below held seats (409 CAPACITY_REDUCTION_CONFLICT)
    const originalCap = await page1.locator('.f7-capacity input').inputValue()
    await page1.locator('.f7-capacity input').fill('4')
    await page1.getByRole('button', { name: 'Lưu cấu hình' }).click()
    await expect(page1.locator('.f7-error')).toContainText('Không thể giảm sức chứa xuống 4')
    await expect(page1.locator('.f7-error')).toContainText('18:00')

    // 3. Concurrent stale revision across 2 tabs (409 REVISION_CONFLICT + refresh CTA)
    await page1.locator('.f7-capacity input').fill('21')
    await page1.getByRole('button', { name: 'Lưu cấu hình' }).click()
    await expect(page1.getByText(/Đã lưu cấu hình giờ mở cửa và sức chứa/)).toBeVisible()

    await page2.locator('.f7-capacity input').fill('19')
    await page2.getByRole('button', { name: 'Lưu cấu hình' }).click()
    await expect(page2.locator('.f7-conflict-box')).toContainText('phiên bản #')
    await page2.getByRole('button', { name: 'Tải lại cấu hình mới nhất' }).click()
    await expect(page2.locator('.f7-capacity input')).toHaveValue('21')

    // 4. Mobile 360px viewport check (no horizontal overflow)
    await page2.setViewportSize({ width: 360, height: 780 })
    const overflow = await page2.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(overflow).toBe(false)
    await page2.setViewportSize({ width: 1280, height: 800 })

    // 5. Admin read-only enforcement (GET 200, PUT/POST 403 FORBIDDEN_ROLE)
    const adminHeaders = { 'X-User-Id': 'admin-case3', 'X-User-Role': 'administrator' }
    const adminGet = await request.get(
      `${API_URL}/api/partner/venues/v-hcmc-001/availability-settings`,
      { headers: adminHeaders },
    )
    expect(adminGet.status()).toBe(200)
    const adminSettings = await adminGet.json()

    const adminPut = await request.put(
      `${API_URL}/api/partner/venues/v-hcmc-001/availability-settings`,
      {
        headers: adminHeaders,
        data: {
          default_slot_capacity: adminSettings.default_slot_capacity,
          operating_hours: adminSettings.operating_hours,
        },
      },
    )
    expect(adminPut.status()).toBe(403)
    expect((await adminPut.json()).detail.code).toBe('FORBIDDEN_ROLE')

    const adminPostBlock = await request.post(
      `${API_URL}/api/partner/venues/v-hcmc-001/blocked-slots`,
      {
        headers: adminHeaders,
        data: {
          blocked_date: openFutureIso(12),
          start_time: '18:00',
          end_time: '19:00',
          reason: 'Admin write forbidden',
        },
      },
    )
    expect(adminPostBlock.status()).toBe(403)
    expect((await adminPostBlock.json()).detail.code).toBe('FORBIDDEN_ROLE')

    // Restore original capacity so manual Case 1 & 2 starts cleanly
    await page2.locator('.f7-capacity input').fill(originalCap || '24')
    await page2.getByRole('button', { name: 'Lưu cấu hình' }).click()
    await expect(page2.getByText(/Đã lưu cấu hình giờ mở cửa và sức chứa/)).toBeVisible()
    await context.close()
  })

  test('public availability API returns persistent slot configuration', async ({ request }) => {
    const response = await request.get(
      `${API_URL}/api/venues/v-hcmc-001/availability?date=2027-01-05&party_size=2`,
    )
    expect(response.ok()).toBeTruthy()
    const body = await response.json()
    expect(body.venue_id).toBe('v-hcmc-001')
    expect(body.slot_granularity_minutes).toBe(30)
    expect(body.slots.length).toBeGreaterThan(0)
    expect(body.slots[0]).toHaveProperty('remaining_capacity')
    expect(body.slots[0]).toHaveProperty('is_blocked')
    expect(['Available', 'Sold out', 'Blocked', 'Past']).toContain(body.slots[0].status)
  })
})
