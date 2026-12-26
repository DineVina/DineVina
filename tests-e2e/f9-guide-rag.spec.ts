import { expect, test } from '@playwright/test'

test.skip('shows a cited guide (GuideAssistant detached from clean chat modal)', async ({ page }) => {
  await page.route('**/api/assistant/guides', async (route) => {
    await route.fulfill({ json: {
      answer: 'Bạn cần đăng nhập để gửi yêu cầu đặt bàn.',
      sources: [{ title: 'Gửi yêu cầu đặt bàn', text: 'Bạn cần đăng nhập.', url: '/' }],
    } })
  })
  await page.goto(process.env.E2E_WEB_URL ?? 'http://127.0.0.1:5173', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Mở trợ lý AI' }).click()
  const dialog = page.getByRole('dialog', { name: 'Gợi ý nhà hàng thông minh' })
  await dialog.getByText('Hỏi cách sử dụng DineVina').click()
  await dialog.getByLabel('Câu hỏi của bạn').fill('Làm sao để đặt bàn?')
  await dialog.getByRole('button', { name: 'Tìm hướng dẫn' }).click()
  await expect(dialog.getByRole('status')).toContainText('Bạn cần đăng nhập')
  await expect(dialog.getByRole('link', { name: 'Gửi yêu cầu đặt bàn' })).toHaveAttribute('href', '/')
})
