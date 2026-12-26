import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

const WEB_URL = process.env.E2E_WEB_URL ?? 'http://127.0.0.1:5173'
const STORAGE_KEY = 'dinevina.f9.chat.v1:guest'

function vietnamDate(offsetDays = 0): string {
  const vietnamNow = Date.now() + 7 * 60 * 60 * 1000
  return new Date(vietnamNow + offsetDays * 86_400_000).toISOString().slice(0, 10)
}

async function openAssistant(page: Page): Promise<Locator> {
  await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Mở trợ lý AI' }).click()
  return page.getByRole('dialog', { name: 'Gợi ý nhà hàng thông minh' })
}

async function sendQuery(dialog: Locator, query: string): Promise<void> {
  await dialog.getByLabel(/Bạn muốn ăn gì hôm nay/).fill(query)
  await dialog.getByRole('button', { name: 'Nhận gợi ý ngay' }).click()
}

test.describe('F9 multi-turn conversation history', () => {
  test('restores local chat history after reload and clears messages, context and storage', async ({
    page,
  }) => {
    const dialog = await openAssistant(page)
    const query = 'Tìm quán Việt ở Quận 1 cho 4 người lúc 19:00 ngày mai, dưới 300.000 đ/người'
    await sendQuery(dialog, query)

    const userMessages = dialog.locator('.recommender-msg[data-role="user"]')
    const assistantMessages = dialog.locator('.recommender-msg[data-role="assistant"]')
    await expect(userMessages).toHaveCount(1)
    await expect(userMessages.first()).toContainText(query)
    await expect(userMessages.first().locator('time')).toBeVisible()
    await expect(assistantMessages).toHaveCount(1)
    await expect(assistantMessages.first().locator('.recommender-card').first()).toBeVisible()
    await expect(assistantMessages.first().locator('.recommender-msg-time')).toBeVisible()

    const storedRaw = await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)
    expect(storedRaw).not.toBeNull()
    const stored = JSON.parse(storedRaw ?? '{}') as {
      messages?: unknown[]
      activeContext?: { district?: string; cuisine?: string; party_size?: number }
    }
    expect(stored.messages).toHaveLength(2)
    expect(stored.activeContext).toMatchObject({
      district: 'Quận 1',
      cuisine: 'Ẩm thực Việt',
      party_size: 4,
    })

    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Mở trợ lý AI' }).click()
    const restored = page.getByRole('dialog', { name: 'Gợi ý nhà hàng thông minh' })
    await expect(restored.locator('.recommender-msg[data-role="user"]')).toHaveCount(1)
    await expect(restored.locator('.recommender-msg[data-role="user"]').first()).toContainText(query)
    await expect(
      restored.locator('.recommender-msg[data-role="assistant"] .recommender-card').first(),
    ).toBeVisible()
    await expect(
      restored.locator('[aria-label="Tiêu chí hệ thống đã hiểu"]').first(),
    ).toContainText('Quận 1')

    await restored.getByRole('button', { name: 'Xóa cuộc trò chuyện' }).click()
    await expect(restored.locator('.recommender-msg')).toHaveCount(0)
    await expect(restored.getByText('Xin chào! Mình là Dine AI.')).toBeVisible()
    await expect
      .poll(() => page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY))
      .toBeNull()
  })

  test('merges structured context across follow-up turns and overrides changed criteria', async ({
    page,
  }) => {
    const requestBodies: Record<string, unknown>[] = []
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().includes('/api/recommendations')) {
        requestBodies.push(request.postDataJSON() as Record<string, unknown>)
      }
    })
    const dialog = await openAssistant(page)
    const tomorrow = vietnamDate(1)
    const userMessages = dialog.locator('.recommender-msg[data-role="user"]')
    const assistantMessages = dialog.locator('.recommender-msg[data-role="assistant"]')

    await sendQuery(
      dialog,
      'Tìm quán Việt ở Quận 1 cho 4 người lúc 19:00 ngày mai, dưới 300.000 đ/người',
    )
    const firstAssistant = assistantMessages.nth(0)
    await expect(firstAssistant.locator('.recommender-card').first()).toBeVisible()
    await expect(firstAssistant.locator('[aria-label="Tiêu chí hệ thống đã hiểu"]')).toContainText(
      'Quận 1',
    )
    await expect(firstAssistant.locator('.recommender-status-bar')).toContainText('4 khách')
    await expect(firstAssistant.locator('.recommender-status-bar')).toContainText('19:00')

    await sendQuery(dialog, 'Đổi sang Quận 3')
    await expect(userMessages).toHaveCount(2)
    await expect(userMessages.nth(1)).toContainText('Đổi sang Quận 3')
    await expect(assistantMessages).toHaveCount(2)
    const secondAssistant = assistantMessages.nth(1)
    const secondBadges = secondAssistant.locator('[aria-label="Tiêu chí hệ thống đã hiểu"]')
    await expect(secondAssistant.locator('.recommender-results')).toBeVisible()
    await expect(secondBadges).toContainText('Quận 3')
    await expect(secondBadges).toContainText('Ẩm thực Việt')
    await expect(secondBadges).toContainText('≤ 300.000 đ')
    await expect(secondAssistant.locator('.recommender-status-bar')).toContainText('4 khách')
    await expect(secondAssistant.locator('.recommender-status-bar')).toContainText('19:00')
    await expect(secondAssistant.locator('.recommender-status-bar')).toContainText(tomorrow)

    await expect.poll(() => requestBodies.length).toBe(2)
    expect(requestBodies[1]).toMatchObject({
      natural_query: 'Đổi sang Quận 3',
      context: {
        district: 'Quận 1',
        cuisine: 'Ẩm thực Việt',
        party_size: 4,
        reserved_time: '19:00',
        reserved_date: tomorrow,
        max_budget_vnd: 300_000,
      },
    })
    expect(JSON.stringify(requestBodies[1])).not.toContain('Tìm quán Việt ở Quận 1')

    await sendQuery(dialog, 'Dưới 200k thôi')
    await expect(userMessages).toHaveCount(3)
    await expect(assistantMessages).toHaveCount(3)
    const thirdAssistant = assistantMessages.nth(2)
    const thirdBadges = thirdAssistant.locator('[aria-label="Tiêu chí hệ thống đã hiểu"]')
    await expect(thirdAssistant.locator('.recommender-results')).toBeVisible()
    await expect(thirdBadges).toContainText('Quận 3')
    await expect(thirdBadges).toContainText('Ẩm thực Việt')
    await expect(thirdBadges).toContainText('≤ 200.000 đ')
    await expect(thirdAssistant.locator('.recommender-status-bar')).toContainText('4 khách')
    await expect(thirdAssistant.locator('.recommender-status-bar')).toContainText('19:00')

    await expect.poll(() => requestBodies.length).toBe(3)
    expect(requestBodies[2]).toMatchObject({
      natural_query: 'Dưới 200k thôi',
      context: {
        district: 'Quận 3',
        cuisine: 'Ẩm thực Việt',
        party_size: 4,
        reserved_time: '19:00',
        reserved_date: tomorrow,
        max_budget_vnd: 300_000,
        min_budget_vnd: null,
      },
    })
  })

  test('clear aborts an in-flight request and removes local history immediately', async ({
    page,
  }) => {
    let releaseRoute!: () => void
    let markStarted!: () => void
    const started = new Promise<void>((resolve) => {
      markStarted = resolve
    })
    await page.route('**/api/recommendations', async (route) => {
      markStarted()
      await new Promise<void>((resolve) => {
        releaseRoute = resolve
      })
      await route.abort().catch(() => undefined)
    })

    const dialog = await openAssistant(page)
    await dialog
      .getByLabel(/Bạn muốn ăn gì hôm nay/)
      .fill('Tìm quán Việt ở Quận 1 cho 4 người lúc 19:00')
    await dialog.getByRole('button', { name: 'Nhận gợi ý ngay' }).click()
    await started
    await expect(dialog.locator('.recommender-typing')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Xóa cuộc trò chuyện' })).toBeEnabled()

    await dialog.getByRole('button', { name: 'Xóa cuộc trò chuyện' }).click()
    await expect(dialog.locator('.recommender-msg')).toHaveCount(0)
    await expect(dialog.getByText('Xin chào! Mình là Dine AI.')).toBeVisible()
    await expect
      .poll(() => page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY))
      .toBeNull()

    releaseRoute()
    await page.waitForTimeout(150)
    await expect(dialog.locator('.recommender-msg')).toHaveCount(0)
    await expect(dialog.getByRole('alert')).toHaveCount(0)
  })
})
