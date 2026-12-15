import { expect, test } from '@playwright/test'

test('the deployed frontend can read the expected venue through its API', async ({ page }) => {
  const venueId = process.env.LIVE_DATABASE_VENUE_ID
  const venueName = process.env.LIVE_DATABASE_VENUE_NAME
  if (!venueId || !venueName) {
    throw new Error('Set LIVE_DATABASE_VENUE_ID and LIVE_DATABASE_VENUE_NAME to a verified GCP-only record')
  }

  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const result = await page.evaluate(async (query) => {
    const response = await fetch(`/api/venues?q=${encodeURIComponent(query)}`)
    return { status: response.status, text: await response.text() }
  }, venueName)

  expect(result.status).toBe(200)
  const body = JSON.parse(result.text)
  expect(body.items).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: venueId, name: venueName }),
  ]))
})
