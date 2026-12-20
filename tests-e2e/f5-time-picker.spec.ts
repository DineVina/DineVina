import { expect, test } from '@playwright/test'

test('time picker only offers full times within opening hours', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: /Hoàng Gia Lẩu/ }) })
  await card.getByRole('button', { name: 'Đặt chỗ', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Đặt bàn', exact: true })
  await dialog.getByRole('button', { name: /^Giờ mong muốn/ }).click()
  const picker = dialog.getByRole('region', { name: 'Chọn giờ mong muốn' })
  const choices = picker.getByRole('group', { name: 'Giờ mong muốn' })
  await expect(choices.getByRole('button').first()).toHaveText('10:30')
  await expect(choices.getByRole('button', { name: '10:15', exact: true })).toHaveCount(0)
  await expect(choices.getByRole('button', { name: '23:00', exact: true })).toHaveCount(0)
  await choices.getByRole('button', { name: '10:30', exact: true }).click()
  await expect(dialog.getByRole('button', { name: /^Giờ mong muốn/ })).toContainText('10:30')
})
