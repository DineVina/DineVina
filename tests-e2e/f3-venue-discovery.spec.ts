import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const WEB_URL = 'http://127.0.0.1:5173'
const API_URL = 'http://127.0.0.1:8000'

type VenueItem = {
  id: string
  name: string
  status: string
  is_sample: boolean
  district: string
  cuisine: string
  min_budget_vnd: number
  max_budget_vnd: number
  max_capacity: number
  rating: number
  review_count: number
  amenities: string[]
}

type VenueListResponse = {
  total: number
  page: number
  page_size: number
  items: VenueItem[]
  available_filters?: {
    districts: string[]
    cuisines: string[]
    amenities: string[]
    total_approved_venues: number
  }
}

async function waitForVenueResponse(
  page: Page,
  predicate: (url: URL) => boolean,
  action: () => Promise<void>,
): Promise<{ url: URL; body: VenueListResponse }> {
  const responsePromise = page.waitForResponse((response) => {
    if (!response.url().includes('/api/venues')) return false
    const parsed = new URL(response.url())
    if (parsed.pathname !== '/api/venues') return false
    return predicate(parsed)
  })
  await action()
  const response = await responsePromise
  expect(response.status()).toBe(200)
  return { url: new URL(response.url()), body: (await response.json()) as VenueListResponse }
}

test.describe('F3 Venue Discovery (UC-C04)', () => {
  test('TC-F3-01 & TC-F3-04: lists only approved venues without requiring sign-in', async ({ page, request }) => {
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('#restaurants .result-count')).toHaveText(/^\d+ kết quả$/)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator('#restaurants .venue-card').first()).toBeVisible()

    const listRes = await request.get(`${API_URL}/api/venues?page_size=50`)
    expect(listRes.status()).toBe(200)
    const listBody = (await listRes.json()) as VenueListResponse
    expect(listBody.items.length).toBe(listBody.total)
    expect(listBody.total).toBeGreaterThanOrEqual(20)
    for (const item of listBody.items) {
      expect(item.status).toBe('approved')
      if (item.id.startsWith('v-hcmc-') || item.id.startsWith('rest_')) {
        expect(item.is_sample).toBe(true)
      }
    }

    const forbiddenIds = [
      'v-unapproved-001',
      'v-unapproved-002',
      'v-unapproved-003',
      'rest_13_unapproved_pending_d1',
      'rest_14_unapproved_returned_d3',
      'rest_15_unapproved_suspended_td',
    ]
    const returnedIds = new Set(listBody.items.map((item) => item.id))
    for (const id of forbiddenIds) {
      expect(returnedIds.has(id)).toBe(false)
    }

    for (const q of ['Chờ Duyệt', 'UNAPPROVED']) {
      const searchRes = await request.get(`${API_URL}/api/venues?q=${encodeURIComponent(q)}`)
      expect(searchRes.status()).toBe(200)
      const searchBody = (await searchRes.json()) as VenueListResponse
      expect(searchBody.total).toBe(0)
      expect(searchBody.items).toEqual([])
    }
  })

  test('TC-F3-02 & TC-F3-03: searches by venue or dish keyword and renders empty state', async ({ page, request }) => {
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    const resultCount = page.locator('#restaurants .result-count')
    await expect(resultCount).toHaveText(/^\d+ kết quả$/)
    const initialCountText = await resultCount.innerText()

    const searchInput = page.locator('.search-panel input[type="text"], .search-panel input:not([type])').first()
    const phoResult = await waitForVenueResponse(
      page,
      (url) => url.searchParams.get('q') === 'Phở',
      async () => {
        await searchInput.fill('Phở')
      },
    )
    const phoIds = new Set(phoResult.body.items.map((item) => item.id))
    expect(phoIds.has('v-hcmc-001')).toBe(true)
    expect(phoIds.has('rest_07_pho_xua_cho_lon')).toBe(true)
    expect(phoIds.has('rest_13_unapproved_pending_d1')).toBe(false)
    await expect(page.locator('#restaurants')).toContainText('Nhà Hàng Việt Xưa Sài Gòn')
    await expect(page.locator('#restaurants')).toContainText('Phở & Dimsum Chợ Lớn')

    const emptyRes = await request.get(`${API_URL}/api/venues?q=xyznonexistent`)
    expect(emptyRes.status()).toBe(200)
    const emptyBody = (await emptyRes.json()) as VenueListResponse
    expect(emptyBody.total).toBe(0)
    expect(emptyBody.items).toEqual([])

    await waitForVenueResponse(
      page,
      (url) => url.searchParams.get('q') === 'xyznonexistent',
      async () => {
        await searchInput.fill('xyznonexistent')
      },
    )
    await expect(resultCount).toHaveText('0 kết quả')
    await expect(page.getByRole('heading', { name: 'Chưa tìm thấy lựa chọn phù hợp' })).toBeVisible()
    await page.locator('#restaurants').getByRole('button', { name: 'Xóa bộ lọc' }).click()
    await expect(resultCount).toHaveText(initialCountText)
  })

  test('TC-F3-05, TC-F3-07 & TC-F3-08: filters by district, cuisine, price range, and amenity', async ({ page }) => {
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('#restaurants .result-count')).toHaveText(/^\d+ kết quả$/)

    const areaSelect = page.getByRole('combobox', { name: 'Khu vực' })
    const cuisineSelect = page.getByRole('combobox', { name: 'Ẩm thực' })
    const priceSelect = page.getByRole('combobox', { name: 'Giá trung bình' })
    const amenitySelect = page.getByRole('combobox', { name: 'Tiện ích' })

    // TC-F3-05: Combined district + cuisine (includes canonical VI/EN matches)
    await waitForVenueResponse(
      page,
      (url) => url.searchParams.get('district') === 'Quận 1',
      async () => {
        await areaSelect.selectOption('Quận 1')
      },
    )
    const comboResult = await waitForVenueResponse(
      page,
      (url) =>
        url.searchParams.get('district') === 'Quận 1' &&
        url.searchParams.get('cuisine') === 'Ẩm thực Việt',
      async () => {
        await cuisineSelect.selectOption('Ẩm thực Việt')
      },
    )
    const comboIds = new Set(comboResult.body.items.map((item) => item.id))
    expect(comboIds.has('v-hcmc-001')).toBe(true)
    expect(comboIds.has('rest_01_bep_vina_d1')).toBe(true)
    expect(comboIds.has('rest_12_saigon_street_d1')).toBe(true)
    expect(comboIds.has('v-hcmc-007')).toBe(false)
    expect(comboIds.has('v-hcmc-008')).toBe(false)

    await page.getByRole('button', { name: 'Xóa tất cả' }).click()

    // TC-F3-07: Price range filter sends min_budget & max_budget and returns overlapping venues
    const priceResult = await waitForVenueResponse(
      page,
      (url) =>
        url.searchParams.get('min_budget') === '200000' &&
        url.searchParams.get('max_budget') === '400000',
      async () => {
        await priceSelect.selectOption('200K – 400K')
      },
    )
    expect(priceResult.body.total).toBeGreaterThan(0)
    for (const item of priceResult.body.items) {
      expect(item.max_budget_vnd).toBeGreaterThanOrEqual(200000)
      expect(item.min_budget_vnd).toBeLessThanOrEqual(400000)
    }

    await page.getByRole('button', { name: 'Xóa tất cả' }).click()

    // TC-F3-08: Private room amenity filter
    const amenityResult = await waitForVenueResponse(
      page,
      (url) => url.searchParams.get('amenity') === 'Phòng riêng',
      async () => {
        await amenitySelect.selectOption('Phòng riêng')
      },
    )
    const amenityIds = new Set(amenityResult.body.items.map((item) => item.id))
    for (const id of [
      'v-hcmc-001',
      'v-hcmc-002',
      'v-hcmc-003',
      'v-hcmc-004',
      'v-hcmc-005',
      'v-hcmc-006',
      'v-hcmc-007',
      'rest_01_bep_vina_d1',
    ]) {
      expect(amenityIds.has(id)).toBe(true)
    }
    expect(amenityIds.has('v-hcmc-008')).toBe(false)
  })

  test('TC-F3-06, TC-F3-11 & TC-F3-12: enforces budget+capacity API, 422 validation, and pagination', async ({ request }) => {
    // TC-F3-06: Combined max_budget & party_size
    const comboRes = await request.get(`${API_URL}/api/venues?max_budget=350000&party_size=150`)
    expect(comboRes.status()).toBe(200)
    const comboBody = (await comboRes.json()) as VenueListResponse
    expect(comboBody.total).toBe(5)
    expect(new Set(comboBody.items.map((item) => item.id))).toEqual(
      new Set([
        'v-hcmc-002',
        'v-hcmc-003',
        'v-hcmc-007',
        'rest_05_hai_san_phu_my',
        'rest_11_fusion_river_bt',
      ]),
    )
    for (const item of comboBody.items) {
      expect(item.min_budget_vnd).toBeLessThanOrEqual(350000)
      expect(item.max_capacity).toBeGreaterThanOrEqual(150)
    }

    // TC-F3-11: Invalid parameters return 422
    for (const query of [
      'party_size=0',
      'min_budget=-50000',
      'min_budget=500000&max_budget=200000',
      'sort=abc',
      'page_size=51',
    ]) {
      const invalidRes = await request.get(`${API_URL}/api/venues?${query}`)
      expect(invalidRes.status(), query).toBe(422)
      if (query === 'min_budget=500000&max_budget=200000') {
        const errorBody = (await invalidRes.json()) as { detail: string }
        expect(errorBody.detail).toContain('min_budget')
        expect(errorBody.detail).toContain('max_budget')
      }
    }

    // TC-F3-12: Disjoint pagination pages and empty page past the end
    const page1 = (await (await request.get(`${API_URL}/api/venues?page=1&page_size=5`)).json()) as VenueListResponse
    const page2 = (await (await request.get(`${API_URL}/api/venues?page=2&page_size=5`)).json()) as VenueListResponse
    expect(page1.items.length).toBe(5)
    expect(page2.items.length).toBe(5)
    const p1Ids = new Set(page1.items.map((item) => item.id))
    for (const item of page2.items) {
      expect(p1Ids.has(item.id)).toBe(false)
    }
    const lastPageNum = Math.ceil(page1.total / 5)
    const lastPage = (await (await request.get(`${API_URL}/api/venues?page=${lastPageNum}&page_size=5`)).json()) as VenueListResponse
    expect(lastPage.items.length).toBeGreaterThan(0)
    expect(lastPage.items.length).toBeLessThanOrEqual(5)
    const pastLast = (await (await request.get(`${API_URL}/api/venues?page=${lastPageNum + 1}&page_size=5`)).json()) as VenueListResponse
    expect(pastLast.total).toBe(page1.total)
    expect(pastLast.items).toEqual([])
  })

  test('TC-F3-09 & TC-F3-10: supports all 5 sort modes with no zero-budget venues', async ({ page, request }) => {
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('#restaurants .result-count')).toHaveText(/^\d+ kết quả$/)

    const sortSelect = page.getByRole('combobox', { name: 'Sắp xếp' })
    const sortValues = await sortSelect.locator('option').evaluateAll((opts) =>
      opts.map((opt) => (opt as HTMLOptionElement).value),
    )
    expect(sortValues).toEqual(['rating', 'price_asc', 'price_desc', 'capacity', 'name'])

    // TC-F3-09: Default rating sort (rating desc, review_count desc)
    const ratingBody = (await (await request.get(`${API_URL}/api/venues?sort=rating&page_size=50`)).json()) as VenueListResponse
    const idx005 = ratingBody.items.findIndex((item) => item.id === 'v-hcmc-005')
    const idx004 = ratingBody.items.findIndex((item) => item.id === 'v-hcmc-004')
    expect(idx005).toBeGreaterThanOrEqual(0)
    expect(idx004).toBeGreaterThan(idx005)
    for (let i = 1; i < ratingBody.items.length; i += 1) {
      expect(ratingBody.items[i - 1].rating).toBeGreaterThanOrEqual(ratingBody.items[i].rating)
    }

    // TC-F3-09: price_asc in UI and API with BUG-F3-03 regression check (no 0 VND budget)
    const priceAscResult = await waitForVenueResponse(
      page,
      (url) => url.searchParams.get('sort') === 'price_asc',
      async () => {
        await sortSelect.selectOption('price_asc')
      },
    )
    expect(priceAscResult.body.items[0].id).toBe('rest_07_pho_xua_cho_lon')
    for (const item of priceAscResult.body.items) {
      expect(item.min_budget_vnd).toBeGreaterThan(0)
    }
    for (let i = 1; i < priceAscResult.body.items.length; i += 1) {
      expect(priceAscResult.body.items[i - 1].min_budget_vnd).toBeLessThanOrEqual(
        priceAscResult.body.items[i].min_budget_vnd,
      )
    }

    // TC-F3-10: price_desc, capacity, and name via UI select
    const priceDescResult = await waitForVenueResponse(
      page,
      (url) => url.searchParams.get('sort') === 'price_desc',
      async () => {
        await sortSelect.selectOption('price_desc')
      },
    )
    for (let i = 1; i < priceDescResult.body.items.length; i += 1) {
      expect(priceDescResult.body.items[i - 1].max_budget_vnd).toBeGreaterThanOrEqual(
        priceDescResult.body.items[i].max_budget_vnd,
      )
    }

    const capacityResult = await waitForVenueResponse(
      page,
      (url) => url.searchParams.get('sort') === 'capacity',
      async () => {
        await sortSelect.selectOption('capacity')
      },
    )
    expect(capacityResult.body.items[0].id).toBe('v-hcmc-007')
    for (let i = 1; i < capacityResult.body.items.length; i += 1) {
      expect(capacityResult.body.items[i - 1].max_capacity).toBeGreaterThanOrEqual(
        capacityResult.body.items[i].max_capacity,
      )
    }

    const nameResult = await waitForVenueResponse(
      page,
      (url) => url.searchParams.get('sort') === 'name',
      async () => {
        await sortSelect.selectOption('name')
      },
    )
    const names = nameResult.body.items.map((item) => item.name.toLowerCase())
    const sortedNames = [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    expect(names).toEqual(sortedNames)
  })

  test('TC-F3-13 & TC-F3-14: loads deduplicated dynamic filters from API and clears all filters', async ({ page, request }) => {
    const filtersRes = await request.get(`${API_URL}/api/venues/filters?exclude_demo=true`)
    expect(filtersRes.status()).toBe(200)
    const filtersBody = (await filtersRes.json()) as {
      districts: string[]
      cuisines: string[]
      amenities: string[]
    }
    expect(new Set(filtersBody.districts).size).toBe(filtersBody.districts.length)
    expect(filtersBody.districts).toContain('Quận 5')
    expect(filtersBody.districts).toContain('Tân Bình')
    expect(filtersBody.districts).not.toContain('District 1')
    expect(filtersBody.amenities).not.toContain('Private Room')

    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    const resultCount = page.locator('#restaurants .result-count')
    await expect(resultCount).toHaveText(/^\d+ kết quả$/)
    const totalBefore = await resultCount.innerText()

    const areaSelect = page.getByRole('combobox', { name: 'Khu vực' })
    const cuisineSelect = page.getByRole('combobox', { name: 'Ẩm thực' })
    const priceSelect = page.getByRole('combobox', { name: 'Giá trung bình' })
    const offerSelect = page.getByRole('combobox', { name: 'Ưu đãi' })
    const amenitySelect = page.getByRole('combobox', { name: 'Tiện ích' })
    const sortSelect = page.getByRole('combobox', { name: 'Sắp xếp' })

    await expect(areaSelect.locator('option')).toHaveCount(filtersBody.districts.length + 1)
    await expect(cuisineSelect.locator('option')).toHaveCount(filtersBody.cuisines.length + 1)
    await expect(amenitySelect.locator('option')).toHaveCount(filtersBody.amenities.length + 1)
    for (const district of filtersBody.districts) {
      await expect(areaSelect.locator('option', { hasText: district })).toHaveCount(1)
    }

    // TC-F3-14: Apply multiple filters + sort, then Clear all
    await areaSelect.selectOption('Quận 1')
    await amenitySelect.selectOption('Phòng riêng')
    await sortSelect.selectOption('price_asc')
    await expect(page.locator('.active-filter-row')).toContainText('Quận 1')
    await expect(page.locator('.active-filter-row')).toContainText('Phòng riêng')

    await page.getByRole('button', { name: 'Xóa tất cả' }).click()
    await expect(page.locator('.active-filter-row')).toHaveCount(0)
    await expect(areaSelect).toHaveValue('Tất cả khu vực')
    await expect(cuisineSelect).toHaveValue('Tất cả')
    await expect(priceSelect).toHaveValue('Giá trung bình')
    await expect(offerSelect).toHaveValue('Ưu đãi')
    await expect(amenitySelect).toHaveValue('Tất cả tiện ích')
    await expect(sortSelect).toHaveValue('rating')
    await expect(resultCount).toHaveText(totalBefore)
  })
})
