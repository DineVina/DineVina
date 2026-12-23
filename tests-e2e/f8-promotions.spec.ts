import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { signInAdmin, signInPartner } from './support/auth'

const WEB_URL = 'http://127.0.0.1:5173'
const PARTNER_URL = 'http://127.0.0.1:5174'
const ADMIN_URL = 'http://127.0.0.1:5175'

test.describe('F8 Promotions Moderation & Visibility Flow', () => {
  test('partner creates draft and submits, admin rejects then approves revision, customer sees live offer until suspended', async ({ page }, testInfo) => {
    const suffix = randomUUID().slice(0, 6)
    const titleV1 = `Ưu đãi E2E V1 ${suffix}`
    const titleV2 = `Ưu đãi E2E V2 ${suffix}`
    const titleV3 = `Ưu đãi E2E V3 ${suffix}`
    const rejectReason = `Thiếu điều kiện khung giờ ${suffix}`
    const suspendReason = `Kết thúc sớm theo kiểm tra ${suffix}`

    // 1. Partner signs in and creates a draft promotion on v-hcmc-001
    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await signInPartner(page, 'partner-f8-e2e')
    await expect(page.getByRole('heading', { name: 'Điều phối vận hành nhà hàng' })).toBeVisible()

    await page.getByRole('tab', { name: 'Khuyến mãi' }).click()
    await expect(page.getByRole('heading', { name: 'Khuyến mãi & nội dung nhà hàng' })).toBeVisible()

    await page.getByRole('button', { name: '+ Tạo khuyến mãi nháp' }).click()
    await page.getByLabel('Tiêu đề *').fill(titleV1)
    await page.getByLabel('Mức giảm (%)').fill('22')
    await page.getByLabel('Điều kiện áp dụng *').fill('Áp dụng bàn từ 4 khách đặt trước 2 tiếng.')
    await page.getByLabel('Mô tả chi tiết').fill('Ưu đãi trải nghiệm cuối tuần F8.')
    await page.getByRole('button', { name: 'Lưu bản nháp' }).click()

    const partnerCardV1 = page.locator('article.promo-staff-card', { hasText: titleV1 })
    await expect(partnerCardV1).toBeVisible()
    await expect(partnerCardV1).toContainText('Bản nháp')

    const activeOffers = page.getByRole('region', { name: 'Ưu đãi đang có hiệu lực' })
    const expectOffersLoaded = async () => {
      await expect(activeOffers.locator('.result-count')).toHaveText(/^\d+ ưu đãi$/)
      await expect(activeOffers.getByRole('alert')).toHaveCount(0)
    }

    // Draft must stay hidden after the public list finishes loading.
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await expectOffersLoaded()
    await expect(page.locator('.live-promo-card', { hasText: titleV1 })).toHaveCount(0)

    // 2. Partner submits draft -> pending
    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('tab', { name: 'Khuyến mãi' }).click()
    const cardToSubmit = page.locator('article.promo-staff-card', { hasText: titleV1 })
    await cardToSubmit.getByRole('button', { name: 'Gửi duyệt' }).click()
    await expect(cardToSubmit).toContainText('Chờ duyệt')

    // 3. Admin signs in and rejects V1 with required reason
    await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded' })
    await signInAdmin(page, 'admin-f8-e2e')
    await expect(page.getByRole('heading', { level: 1, name: 'Hỗ trợ đặt bàn' })).toBeVisible()

    await page.getByRole('tab', { name: 'Duyệt khuyến mãi' }).click()
    await page.getByRole('button', { name: titleV1 }).click()
    const adminCardV1 = page.getByRole('article', { name: `Ưu đãi ${titleV1}` })
    await expect(adminCardV1).toBeVisible()
    await adminCardV1.getByRole('button', { name: 'Từ chối' }).click()
    await adminCardV1.getByLabel('Lý do từ chối').fill(rejectReason)
    await adminCardV1.getByRole('button', { name: 'Xác nhận từ chối' }).click()
    await expect(adminCardV1).toContainText('Bị từ chối')
    const adminCardV1Evidence = testInfo.outputPath('f8-admin-rejected.png')
    await adminCardV1.screenshot({ path: adminCardV1Evidence })
    await testInfo.attach('f8-admin-rejected', { path: adminCardV1Evidence, contentType: 'image/png' })

    // 4. Partner sees rejection reason, edits to V2, submits, and Admin approves V2
    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('tab', { name: 'Khuyến mãi' }).click()
    const rejectedCard = page.locator('article.promo-staff-card', { hasText: titleV1 })
    await expect(rejectedCard).toContainText(rejectReason)
    await rejectedCard.getByRole('button', { name: 'Sửa' }).click()
    await page.getByLabel('Tiêu đề *').fill(titleV2)
    await page.getByRole('button', { name: 'Lưu bản nháp chỉnh sửa' }).click()

    const cardV2 = page.locator('article.promo-staff-card', { hasText: titleV2 })
    await expect(cardV2).toContainText('Phiên bản #2')
    await cardV2.getByRole('button', { name: 'Gửi duyệt' }).click()
    await expect(cardV2).toContainText('Chờ duyệt')

    await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('tab', { name: 'Duyệt khuyến mãi' }).click()
    await page.getByRole('button', { name: titleV2 }).click()
    const adminCardV2 = page.getByRole('article', { name: `Ưu đãi ${titleV2}` })
    await adminCardV2.getByRole('button', { name: 'Duyệt', exact: true }).click()
    await expect(adminCardV2).toContainText('Đã duyệt')
    await expect(adminCardV2).toContainText('Đang công khai')

    // 5. Customer sees V2 on Homepage and on the Venue Detail page (/nha-hang/:id) -> Ưu đãi tab
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    const homePromo = page.locator('.live-promo-card', { hasText: titleV2 })
    await expect(homePromo).toBeVisible()
    const homePromoEvidence = testInfo.outputPath('f8-approved-offer-public.png')
    await homePromo.screenshot({ path: homePromoEvidence })
    await testInfo.attach('f8-approved-offer-public', { path: homePromoEvidence, contentType: 'image/png' })
    await homePromo.getByRole('button', { name: 'Xem nhà hàng →' }).click()

    await expect(page).toHaveURL(/\/nha-hang\/.+\?tab=uu-dai$/)
    const detailPage = page.getByRole('main', { name: /Chi tiết Nhà Hàng Việt Xưa Sài Gòn/ })
    await expect(detailPage).toBeVisible()
    await expect(detailPage.getByRole('tab', { name: /Ưu đãi/ })).toHaveAttribute('aria-selected', 'true')
    await expect(detailPage.locator('.promo-detail-card', { hasText: titleV2 })).toBeVisible()
    await detailPage.getByRole('navigation', { name: 'Đường dẫn' }).getByRole('button', { name: 'Khám phá' }).click()
    await expect(page).toHaveURL(WEB_URL.replace(/\/$/, '') + '/')

    // 6. Partner edits approved promotion to V3 -> V2 remains public while V3 is pending!
    await page.goto(PARTNER_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('tab', { name: 'Khuyến mãi' }).click()
    const liveCard = page.locator('article.promo-staff-card', { hasText: titleV2 })
    await liveCard.getByRole('button', { name: 'Sửa' }).click()
    await page.getByLabel('Tiêu đề *').fill(titleV3)
    await page.getByRole('button', { name: 'Lưu bản nháp chỉnh sửa' }).click()
    const cardV3 = page.locator('article.promo-staff-card', { hasText: titleV3 })
    await expect(cardV3).toContainText(titleV2)
    await cardV3.getByRole('button', { name: 'Gửi duyệt' }).click()

    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.live-promo-card', { hasText: titleV2 })).toBeVisible()
    await expect(page.locator('.live-promo-card', { hasText: titleV3 })).toHaveCount(0)

    // 7. Admin suspends promotion -> disappears immediately from Customer Portal
    await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('tab', { name: 'Duyệt khuyến mãi' }).click()
    await page.getByRole('button', { name: titleV3 }).click()
    const adminCardV3 = page.getByRole('article', { name: `Ưu đãi ${titleV3}` })
    await adminCardV3.getByRole('button', { name: 'Tạm ngưng', exact: true }).click()
    await adminCardV3.getByLabel('Lý do tạm ngưng').fill(suspendReason)
    await adminCardV3.getByRole('button', { name: 'Xác nhận tạm ngưng' }).click()
    await expect(adminCardV3).toContainText('Tạm ngưng')

    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await expectOffersLoaded()
    await expect(page.locator('.live-promo-card', { hasText: titleV2 })).toHaveCount(0)
    await expect(page.locator('.live-promo-card', { hasText: titleV3 })).toHaveCount(0)
  })
})
