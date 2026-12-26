import { expect, test } from '@playwright/test'
import type { Locator } from '@playwright/test'

const futureDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' }).format(new Date(Date.now() + 2 * 86_400_000))
const futureDateLabel = futureDate.split('-').reverse().join('/')
function dateChoice(dialog: Locator) { return dialog.getByRole('button', { name: /^Ngày đến/ }) }
async function selectFutureDate(dialog: Locator) {
  await dateChoice(dialog).click()
  const calendar = dialog.getByRole('region', { name: 'Lịch chọn ngày' })
  const day = calendar.getByRole('button', { name: futureDateLabel, exact: true })
  if (await day.count() === 0) await calendar.getByRole('button', { name: 'Tháng sau' }).click()
  await day.click()
}
test('available times are selected in the first step', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: /Hoàng Gia Lẩu/ }) })
  await card.getByRole('button', { name: 'Đặt chỗ', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Đặt bàn', exact: true })
  await selectFutureDate(dialog)
  const steps = dialog.getByRole('list', { name: 'Tiến trình đặt bàn' })
  await expect(steps.getByRole('listitem')).toHaveCount(2)
  await expect(steps).toContainText('Chọn ngày giờ')
  await expect(dialog.getByRole('button', { name: /^Giờ mong muốn/ })).toHaveCount(0)
  const choices = dialog.getByRole('group', { name: 'Chọn giờ đến' })
  await choices.locator('button:enabled').first().click()
  await expect(steps.getByRole('listitem').nth(1)).toHaveAttribute('aria-current', 'step')
  await expect(dialog.getByRole('heading', { name: 'Kiểm tra thông tin trước khi gửi' })).toBeVisible()
})

test('the branch demo preserves booking criteria and uses only frontend availability', async ({ page }) => {
  const bookingRequests: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (/^\/api\/(?:reservations(?:\/|$)|venues\/[^/]+\/(?:availability|branches)$)/.test(path)) {
      bookingRequests.push(path)
    }
  })
  await page.goto('/?demo=branches', { waitUntil: 'domcontentloaded' })

  const chooser = page.getByRole('dialog', { name: 'Chọn địa điểm đặt bàn' })
  await expect(chooser.getByText('Dữ liệu mô phỏng để thử luồng chọn chi nhánh.')).toBeVisible()
  await chooser.getByRole('button', { name: /Quận 1/ }).click()

  const booking = page.getByRole('dialog', { name: 'Đặt bàn', exact: true })
  await selectFutureDate(booking)
  await booking.getByLabel('Số khách', { exact: true }).fill('4')
  const choices = booking.getByRole('group', { name: 'Chọn giờ đến' })
  await expect(choices.getByRole('button', { name: /19:00/ })).toBeDisabled()
  await booking.getByRole('button', { name: 'Đổi chi nhánh' }).click()
  await chooser.getByRole('button', { name: /Quận 3/ }).click()

  await expect(booking.getByRole('heading', { name: /Quận 3/ })).toBeVisible()
  await expect(dateChoice(booking)).toContainText(futureDateLabel)
  await expect(booking.getByLabel('Số khách', { exact: true })).toHaveValue('4')
  await choices.getByRole('button', { name: '19:00', exact: true }).click()
  await expect(booking.getByText('Đây là bản mô phỏng. Thông tin trên chỉ dùng để xem trước.')).toBeVisible()
  await expect(booking.getByRole('button', { name: 'Gửi yêu cầu đặt bàn' })).toHaveCount(0)
  await booking.getByRole('button', { name: 'Kết thúc mô phỏng' }).click()
  await expect(booking).toBeHidden()
  expect(bookingRequests).toEqual([])
})

