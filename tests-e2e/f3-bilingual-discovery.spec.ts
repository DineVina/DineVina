import { expect, test } from '@playwright/test'

const WEB_URL = process.env.E2E_WEB_URL ?? 'http://127.0.0.1:5173'

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', (route) => route.abort())
})

test.describe('F3 Bilingual Customer UI & Equivalent Filter Alignment', () => {
  test('defaults to Vietnamese, loads deduplicated API filters, switches to English via keyboard, preserves state & names, and persists choice', async ({
    page,
  }) => {
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
    await expect(page.getByText('20 nhà hàng đã duyệt')).toBeVisible()

    // Filter options come from /api/venues/filters with zero bilingual duplicates
    const districtSelect = page.getByRole('combobox', { name: 'Khu vực' }).first()
    const districtLabelsVi = await districtSelect.locator('option').allTextContents()
    expect(districtLabelsVi).toContain('Quận 1')
    expect(districtLabelsVi).toContain('Quận 5')
    expect(districtLabelsVi).toContain('Tân Bình')
    expect(districtLabelsVi).not.toContain('District 1')
    expect(districtLabelsVi).not.toContain('Binh Thanh')

    // Select Quận 1 -> returns all 5 approved District 1 / Quận 1 venues
    await districtSelect.selectOption('district_1')
    await expect(page.getByText('5 nhà hàng đã duyệt')).toBeVisible()
    await expect(page.locator('#restaurants')).toContainText('Nhà Hàng Việt Xưa Sài Gòn')
    await expect(page.locator('#restaurants')).toContainText('Bếp Vina Sài Gòn')

    // Switch to English using keyboard
    const enBtn = page.getByRole('group', { name: 'Ngôn ngữ' }).getByRole('button', { name: 'English' })
    await enBtn.focus()
    await page.keyboard.press('Enter')

    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByText('5 approved restaurants')).toBeVisible()
    const districtSelectEn = page.getByRole('combobox', { name: 'District' }).first()
    await expect(districtSelectEn).toHaveValue('district_1')
    const districtLabelsEn = await districtSelectEn.locator('option').allTextContents()
    expect(districtLabelsEn).toContain('District 1')
    expect(districtLabelsEn).toContain('District 5')
    expect(districtLabelsEn).toContain('Tan Binh')
    expect(districtLabelsEn).not.toContain('Quận 1')

    // Restaurant names stay verbatim after switching to English
    await expect(page.locator('#restaurants')).toContainText('Nhà Hàng Việt Xưa Sài Gòn')
    await expect(page.locator('#restaurants')).toContainText('Bếp Vina Sài Gòn')

    // Open detail modal & verify dish names stay verbatim while admin divisions & amenities localize
    await page
      .locator('article')
      .filter({ hasText: 'Nhà Hàng Việt Xưa Sài Gòn' })
      .getByRole('button', { name: /Details · Menu · Reviews/ })
      .click()
    const detail = page.getByRole('dialog', { name: 'Details for Nhà Hàng Việt Xưa Sài Gòn' })
    await expect(detail.getByRole('heading', { name: 'Nhà Hàng Việt Xưa Sài Gòn' })).toBeVisible()
    await expect(detail).toContainText('District 1')
    await expect(detail).toContainText('Private Room')
    await detail.getByRole('tab', { name: /Menu/ }).click()
    await expect(detail).toContainText('Phở bò Wagyu')
    await expect(detail).toContainText('VND')
    await detail.getByRole('button', { name: 'Close' }).click()

    // Reload preserves English choice via localStorage
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByText('20 approved restaurants')).toBeVisible()
  })

  test('matches Private Room equivalents, combined filters, sorting, clear-all, and excludes unapproved venues', async ({
    page,
  }) => {
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await page.getByRole('group', { name: 'Ngôn ngữ' }).getByRole('button', { name: 'English' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')

    // Open advanced filters & choose Private Room amenity
    await page.getByRole('button', { name: /More filters/ }).click()
    await page.getByLabel('Amenity').selectOption('private_room')
    await expect(page.getByText('14 approved restaurants')).toBeVisible()

    // Combine with District 1 + Vietnamese cuisine
    await page.getByRole('combobox', { name: 'District' }).first().selectOption('district_1')
    await page.getByRole('combobox', { name: 'Cuisine' }).first().selectOption('vietnamese')
    await expect(page.getByText('2 approved restaurants')).toBeVisible()
    await expect(page.locator('#restaurants')).toContainText('Nhà Hàng Việt Xưa Sài Gòn')
    await expect(page.locator('#restaurants')).toContainText('Bếp Vina Sài Gòn')
    await expect(page.locator('#restaurants')).not.toContainText('UNAPPROVED')
    await expect(page.locator('#restaurants')).not.toContainText('Pending Moderation')

    // Change sort option to Name A-Z
    const [sortResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/venues?') && r.url().includes('sort=name')),
      page.getByLabel('Sort by').selectOption('name'),
    ])
    expect(sortResp.status()).toBe(200)

    // Clear all resets all filters
    await page.getByRole('button', { name: 'Clear all' }).click()
    await expect(page.getByText('20 approved restaurants')).toBeVisible()
  })

  test('handles empty state, API error retry, unknown facet fallback, and missing storage gracefully', async ({
    page,
  }) => {
    // Simulate unavailable localStorage before page load
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError')
        },
      })
    })

    // Return an unknown facet in /api/venues/filters to verify unchanged fallback label
    await page.route('**/api/venues/filters', async (route) => {
      const resp = await route.fetch()
      const data = await resp.json()
      data.amenity_options.push({
        value: 'ev charging',
        label_vi: 'EV Charging',
        label_en: 'EV Charging',
        aliases: ['EV Charging'],
      })
      await route.fulfill({ response: resp, json: data })
    })
    await page.route('**/api/venues?*', async (route) => {
      const url = route.request().url()
      if (url.includes('q=triggererror')) {
        await route.fulfill({ status: 500, json: { detail: 'Simulated outage' } })
        return
      }
      const resp = await route.fetch()
      const data = await resp.json()
      if (data.available_filters?.amenity_options) {
        data.available_filters.amenity_options.push({
          value: 'ev charging',
          label_vi: 'EV Charging',
          label_en: 'EV Charging',
          aliases: ['EV Charging'],
        })
      }
      await route.fulfill({ response: resp, json: data })
    })

    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi')

    // Language switch works in session even when localStorage throws
    await page.getByRole('group', { name: 'Ngôn ngữ' }).getByRole('button', { name: 'English' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')

    // Unknown facet remains visible and unchanged
    await page.getByRole('button', { name: /More filters/ }).click()
    await expect(page.getByLabel('Amenity').locator('option', { hasText: 'EV Charging' })).toHaveCount(1)

    // Empty state in English
    const searchInput = page.getByLabel('What would you like to eat?')
    await searchInput.fill('xyznonexistent')
    await expect(page.getByRole('heading', { name: 'No matching restaurants found' })).toBeVisible()

    // Error state in English
    await searchInput.fill('triggererror')
    await expect(page.getByRole('heading', { name: 'Unable to connect to restaurant data' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  })

  test('preserves booking and recommender modal state when switching language mid-journey and localizes validation', async ({
    page,
  }) => {
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })

    // Open booking modal, change guest count, switch language inside modal
    await page.locator('article').filter({ hasText: 'Nhà Hàng Việt Xưa Sài Gòn' }).getByRole('button', { name: 'Đặt chỗ' }).click()
    const bookingDialog = page.getByRole('dialog', { name: 'Đặt bàn' })
    await bookingDialog.getByRole('button', { name: 'Tăng số khách' }).click()
    await expect(bookingDialog.getByRole('spinbutton', { name: 'Số khách' })).toHaveValue('3')

    await bookingDialog.getByRole('group', { name: 'Ngôn ngữ' }).getByRole('button', { name: 'English' }).click()
    const bookingDialogEn = page.getByRole('dialog', { name: 'Book a table' })
    await expect(bookingDialogEn).toBeVisible()
    await expect(bookingDialogEn.getByRole('spinbutton', { name: 'Guests' })).toHaveValue('3')
    await expect(bookingDialogEn.getByRole('heading', { name: 'Nhà Hàng Việt Xưa Sài Gòn' })).toBeVisible()
    await bookingDialogEn.getByRole('button', { name: 'Close' }).click()

    // Open recommender modal, verify English validation when consent unchecked
    await page.getByRole('button', { name: 'Open AI assistant' }).click()
    const recDialog = page.getByRole('dialog', { name: 'Smart restaurant recommender F9' })
    await recDialog.getByLabel(/I agree for DineVina/).uncheck()
    await recDialog.getByRole('button', { name: 'Get recommendations' }).click()
    await expect(recDialog.getByRole('alert')).toContainText('agree to session preference processing')
    await recDialog.getByRole('button', { name: 'Close' }).click()

    // Login page supports English & localized validation
    await page.goto(`${WEB_URL}/login/user`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByText('Please enter your email or phone number.')).toBeVisible()
  })
})
