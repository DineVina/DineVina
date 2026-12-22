import { expect, test } from '@playwright/test'

const WEB_URL = process.env.E2E_WEB_URL ?? 'http://127.0.0.1:5173'

test.describe('About page (/gioi-thieu)', () => {
  test('reveals project, team and contact sections after the session check', async ({ page }) => {
    await page.goto(`${WEB_URL}/gioi-thieu`, { waitUntil: 'domcontentloaded' })

    await expect(page.getByRole('heading', { level: 1, name: /Nền tảng kết nối/ })).toBeVisible()
    await expect(page.locator('.about-overview')).toHaveClass(/is-visible/)

    const team = page.locator('.ab-member')
    await expect(team).toHaveCount(5)
    await team.last().scrollIntoViewIfNeeded()
    await expect(team.last()).toHaveClass(/is-visible/)

    const contact = page.locator('#lien-he')
    await contact.scrollIntoViewIfNeeded()
    await expect(contact).toHaveClass(/is-visible/)
    await expect(contact.getByRole('link', { name: /hoangcaophong\.work@gmail\.com/ })).toHaveAttribute('href', 'mailto:hoangcaophong.work@gmail.com')
  })
})
