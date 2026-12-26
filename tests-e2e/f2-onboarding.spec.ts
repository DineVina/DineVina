import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { signInAdmin, signInPartner } from './support/auth'

const WEB_URL = process.env.E2E_WEB_URL ?? 'http://127.0.0.1:5173'
const PARTNER_URL = process.env.E2E_PARTNER_URL ?? 'http://127.0.0.1:5174'
const ADMIN_URL = process.env.E2E_ADMIN_URL ?? 'http://127.0.0.1:5175'

test.describe('F2 Venue Onboarding & Moderation Flow', () => {
  test('partner creates draft, fails submit if incomplete, submits full profile, admin returns with reason, partner fixes & resubmits, admin approves, customer sees in F3', async ({ page }, testInfo) => {
    await page.route('**/api/venues/filters', async (route) => {
      if (new URL(route.request().url()).port !== '5174') return route.continue()
      const response = await route.fetch()
      const data = await response.json()
      data.amenities = [...new Set([...data.amenities, 'Hỗ trợ hội thảo'])]
      await route.fulfill({ response, json: data })
    })
    const suffix = randomUUID().slice(0, 6)
    const partnerId = `partner-f2-${suffix}`
    const venueV1 = `Nhà Hàng Cốm Xanh ${suffix}`
    const venueV2 = `Nhà Hàng Cốm Xanh Mới ${suffix}`
    const returnReason = `Cần bổ sung mô tả phòng VIP và cập nhật số hotline ${suffix}`

    // 1. Partner signs in and creates an incomplete draft first
    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await signInPartner(page, partnerId)
    await expect(page.getByRole('heading', { name: 'Điều phối vận hành nhà hàng' })).toBeVisible()

    await page.getByRole('tab', { name: 'Hồ sơ nhà hàng' }).click()
    await expect(page.getByRole('heading', { name: 'Hồ sơ nhà hàng & Đăng ký đối tác' })).toBeVisible()

    await page.getByRole('button', { name: '+ Tạo hồ sơ nhà hàng' }).click()
    await page.getByLabel('Tên nhà hàng *').fill(venueV1)
    await page.getByRole('button', { name: 'Lưu bản nháp' }).click()

    const incompleteCard = page.locator('article.onboard-card', { hasText: venueV1 })
    await expect(incompleteCard).toBeVisible()
    await expect(incompleteCard).toContainText('Bản nháp')
    await expect(incompleteCard).toContainText('Chưa đủ điều kiện gửi duyệt')

    // The newly created venue is selectable in every partner module without another login.
    await page.getByRole('tab', { name: 'Quản lý menu' }).click()
    await expect(page.getByLabel('Nhà hàng đang quản lý')).toContainText(venueV1)
    await page.getByRole('tab', { name: 'Lịch mở cửa & Tổng quan' }).click()
    await expect(page.getByLabel('Nhà hàng đang quản lý')).toContainText(venueV1)
    await page.getByRole('tab', { name: 'Khuyến mãi' }).click()
    await expect(page.getByLabel('Nhà hàng quản lý')).toContainText(venueV1)
    await page.getByRole('tab', { name: 'Hồ sơ nhà hàng' }).click()

    // Trying to submit incomplete draft must fail and stay draft
    await incompleteCard.getByRole('button', { name: 'Gửi duyệt' }).click()
    await expect(page.getByRole('alert')).toContainText('Vui lòng điền đầy đủ')
    await expect(incompleteCard).toContainText('Bản nháp')

    // 2. Partner fills all 10 required fields and submits
    await incompleteCard.getByRole('button', { name: 'Sửa hồ sơ' }).click()
    await page.getByLabel('Quận / khu vực *').fill('Quận 1')
    await page.getByLabel('Loại ẩm thực *').fill('Món Việt')
    await page.getByLabel('Địa chỉ chi tiết *').fill('68 Hai Bà Trưng, Bến Nghé')
    await page.getByLabel('Giá tối thiểu / khách (VNĐ) *').fill('200000')
    await page.getByLabel('Giá tối đa / khách (VNĐ) *').fill('450000')
    await page.getByLabel('Sức chứa tối đa (khách) *').fill('90')
    await expect(page.getByLabel('Nhãn khoảng giá (tự tạo nếu để trống)')).toHaveCount(0)
    await page.getByLabel('Giờ mở cửa từ - giờ').selectOption('10')
    await page.getByLabel('Giờ mở cửa từ - phút').selectOption('15')
    await expect(page.getByLabel('Giờ mở cửa đến - giờ').locator('option[value="09"]')).toBeDisabled()
    await page.getByLabel('Giờ mở cửa đến - giờ').selectOption('10')
    await expect(page.getByLabel('Giờ mở cửa đến - phút').locator('option[value="15"]')).toBeDisabled()
    await page.getByLabel('Giờ mở cửa đến - giờ').selectOption('22')
    await page.getByLabel('Giờ mở cửa đến - phút').selectOption('30')
    await page.getByLabel('Giờ mở cửa từ - giờ').selectOption('23')
    await expect(page.getByLabel('Giờ mở cửa đến - giờ')).toHaveValue('')
    await page.getByLabel('Giờ mở cửa từ - giờ').selectOption('10')
    await page.getByLabel('Giờ mở cửa đến - giờ').selectOption('22')
    await page.getByLabel('Giờ mở cửa đến - phút').selectOption('30')
    await page.getByText('Chọn tiện ích', { exact: true }).click()
    await expect(page.getByLabel('Wi-Fi', { exact: true })).toBeVisible()
    await expect(page.getByLabel('Wi-Fi miễn phí', { exact: true })).toHaveCount(0)
    await page.getByLabel('Phòng riêng', { exact: true }).check()
    await page.getByLabel('Chỗ đậu ô tô', { exact: true }).check()
    await page.getByLabel('Hỗ trợ hội thảo', { exact: true }).check()
    await page.getByLabel('Số điện thoại liên hệ *').fill('028 3822 7766')
    await page.getByLabel('Mô tả nhà hàng *').fill('Không gian ẩm thực Việt đương đại phục vụ gia đình và tiếp khách.')
    const coverUrl = '/api/venue-cover-images/0123456789abcdef0123456789abcdef.webp'
    await page.route('**/api/partner/venue-cover-images', (route) => route.fulfill({ status: 201, json: { url: coverUrl } }))
    await page.getByLabel('Ảnh bìa nhà hàng *').setInputFiles({
      name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from('image test'),
    })
    await expect(page.getByAltText(`Ảnh bìa ${venueV1}`)).toHaveAttribute('src', coverUrl)
    await page.getByRole('button', { name: 'Lưu & Gửi duyệt' }).click()

    const pendingCard = page.locator('article.onboard-card', { hasText: venueV1 })
    await expect(pendingCard).toContainText('Chờ duyệt')

    // Pending venue must NOT appear on Customer Portal F3
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    const pendingSearch = page.waitForResponse((response) => {
      const url = new URL(response.url())
      return url.pathname === '/api/venues' && url.searchParams.get('q') === venueV1 && response.ok()
    })
    await page.getByPlaceholder('Tên nhà hàng, món ăn (VD: Phở bò Wagyu, Dimsum)...').fill(venueV1)
    await pendingSearch
    await expect(page.getByRole('heading', { name: 'Chưa tìm thấy lựa chọn phù hợp' })).toBeVisible()
    await expect(page.locator('.venue-card', { hasText: venueV1 })).toHaveCount(0)

    // 3. Admin signs in, inspects detail, and returns with mandatory reason
    await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded' })
    await signInAdmin(page, `admin-f2-${suffix}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Hỗ trợ đặt bàn' })).toBeVisible()

    await page.getByRole('tab', { name: 'Duyệt nhà hàng' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Duyệt nhà hàng' })).toBeVisible()

    await page.getByRole('button', { name: venueV1 }).click()
    const adminCardV1 = page.getByRole('article', { name: `Hồ sơ ${venueV1}` })
    await expect(adminCardV1).toBeVisible()
    await expect(adminCardV1).toContainText('028 3822 7766')
    await expect(adminCardV1).toContainText('10:15 - 22:30')
    await expect(adminCardV1).toContainText('200.000 – 450.000')

    await adminCardV1.getByRole('button', { name: 'Trả sửa' }).click()
    await adminCardV1.getByLabel('Lý do trả sửa').fill(returnReason)
    await adminCardV1.getByRole('button', { name: 'Xác nhận trả sửa' }).click()
    await expect(adminCardV1).toContainText('Cần sửa')

    // 4. Partner sees return reason, edits to V2, and resubmits
    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('tab', { name: 'Hồ sơ nhà hàng' }).click()
    const returnedCard = page.locator('article.onboard-card', { hasText: venueV1 })
    await expect(returnedCard).toContainText('Cần sửa')
    await expect(returnedCard).toContainText(returnReason)
    await expect(returnedCard).toContainText('200K – 450K')
    const returnedCardEvidence = testInfo.outputPath('f2-returned-with-reason.png')
    await returnedCard.screenshot({ path: returnedCardEvidence })
    await testInfo.attach('f2-returned-with-reason', { path: returnedCardEvidence, contentType: 'image/png' })

    await returnedCard.getByRole('button', { name: 'Sửa hồ sơ' }).click()
    await expect(page.getByLabel('Giờ mở cửa từ - giờ')).toHaveValue('10')
    await expect(page.getByLabel('Giờ mở cửa từ - phút')).toHaveValue('15')
    await expect(page.getByLabel('Giờ mở cửa đến - giờ')).toHaveValue('22')
    await expect(page.getByLabel('Giờ mở cửa đến - phút')).toHaveValue('30')
    await page.getByText('Đã chọn 3 tiện ích', { exact: true }).click()
    await expect(page.getByLabel('Phòng riêng', { exact: true })).toBeChecked()
    await expect(page.getByLabel('Chỗ đậu ô tô', { exact: true })).toBeChecked()
    await expect(page.getByLabel('Hỗ trợ hội thảo', { exact: true })).toBeChecked()
    await page.getByLabel('Giá tối đa / khách (VNĐ) *').fill('500000')
    await page.getByLabel('Tên nhà hàng *').fill(venueV2)
    await page.getByLabel('Mô tả nhà hàng *').fill('Không gian Việt đương đại có phòng VIP 20 khách và âm thanh chuẩn.')
    await page.getByRole('button', { name: 'Lưu & Gửi duyệt' }).click()

    const resubmittedCard = page.locator('article.onboard-card', { hasText: venueV2 })
    await expect(resubmittedCard).toContainText('Chờ duyệt')
    await expect(resubmittedCard).toContainText('Phiên bản #2')
    await expect(resubmittedCard).toContainText('200K – 500K')

    // 5. Admin approves V2
    await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('tab', { name: 'Duyệt nhà hàng' }).click()
    await page.getByRole('button', { name: venueV2 }).click()
    const adminCardV2 = page.getByRole('article', { name: `Hồ sơ ${venueV2}` })
    await expect(adminCardV2).toBeVisible()
    await adminCardV2.getByRole('button', { name: 'Duyệt', exact: true }).click()
    await expect(adminCardV2).toContainText('Đã duyệt')
    await expect(adminCardV2).toContainText('Hiển thị công khai')

    // 6. Customer discovers approved V2 in F3 search and detail modal
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await page.getByPlaceholder('Tên nhà hàng, món ăn (VD: Phở bò Wagyu, Dimsum)...').fill(venueV2)
    const customerCard = page.locator('.venue-card', { hasText: venueV2 })
    await expect(customerCard).toBeVisible()

    await customerCard.getByRole('button', { name: /Xem chi tiết/ }).click()
    await expect(page).toHaveURL(/\/nha-hang\//)
    const detailDialog = page.getByRole('main', { name: new RegExp(venueV2) })
    await expect(detailDialog).toBeVisible()
    await expect(detailDialog).toContainText('68 Hai Bà Trưng')
    await expect(detailDialog).toContainText('028 3822 7766')
    await expect(detailDialog).toContainText('200K – 500K')
    const detailDialogEvidence = testInfo.outputPath('f2-approved-in-discovery.png')
    await detailDialog.screenshot({ path: detailDialogEvidence })
    await testInfo.attach('f2-approved-in-discovery', { path: detailDialogEvidence, contentType: 'image/png' })
  })
})

test('partner sees upload errors and can retry choosing an image', async ({ page }) => {
  await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
  await signInPartner(page, `partner-upload-${randomUUID().slice(0, 6)}`)
  await page.getByRole('tab', { name: 'Hồ sơ nhà hàng' }).click()
  await page.getByRole('button', { name: '+ Tạo hồ sơ nhà hàng' }).click()
  const picker = page.getByLabel('Ảnh bìa nhà hàng *')
  await picker.setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) })
  await expect(page.getByRole('alert')).toContainText('Ảnh không được lớn hơn 5 MB')
  await page.route('**/api/partner/venue-cover-images', (route) => route.fulfill({ status: 503, json: { detail: 'Kho ảnh chưa sẵn sàng.' } }))
  await picker.setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from('image') })
  await expect(page.getByRole('alert')).toContainText('Kho ảnh chưa sẵn sàng.')
  await expect(picker).toBeEnabled()
})
