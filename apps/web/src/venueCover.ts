import { DEFAULT_VENUE_COVER } from '@dinevina/shared'
import grill from './assets/home/partner-grill.webp'
import hotpot from './assets/home/deal-hotpot.webp'
import vietnameseClayPot from './assets/home/event-family.webp'
import japanese from './assets/cuisine/japanese.webp'
import vegetarian from './assets/cuisine/vegetarian.webp'
import vietnameseGrill from './assets/cuisine/vietnamese-2.webp'
import western from './assets/cuisine/western.webp'

// So khớp nguyên từ (kể cả chữ có dấu), tránh "hàn" khớp nhầm vào "Nhà Hàng".
const word = (pattern: string) => new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, 'iu')

// Ảnh minh hoạ lấy từ Figma "Customer v2", dùng khi quán chưa có ảnh bìa thật.
const CUISINE_IMAGES: Array<[RegExp, string[]]> = [
  [word('lẩu|hot ?pot'), [hotpot]],
  [word('nướng|bbq|grill|yakiniku'), [grill, vietnameseGrill]],
  [word('nhật bản|nhật|sushi|sashimi|japanese|hàn quốc|korean'), [japanese]],
  [word('chay|vegan|vegetarian'), [vegetarian]],
  [word('âu|steak|bít tết|fusion|pizza|pasta|western'), [western]],
  [word('hải sản|seafood'), [vietnameseGrill, hotpot]],
]
const DEFAULT_IMAGES = [vietnameseClayPot, vietnameseGrill, hotpot, vegetarian]

function hash(value: string) {
  let result = 0
  for (const char of value) result = (result * 31 + char.charCodeAt(0)) >>> 0
  return result
}

export function hasRealCover(image?: string | null): image is string {
  return Boolean(image) && image !== DEFAULT_VENUE_COVER
}

/**
 * Ảnh hiển thị cho quán: ảnh bìa thật nếu có; nếu không, chọn ảnh minh hoạ theo loại ẩm thực.
 * Trong cùng một nhóm, ảnh được chọn cố định theo mã quán để các quán cạnh nhau ít bị trùng.
 */
export function venueCover(venue: { id: string | number; image?: string | null; cuisine?: string; name?: string }) {
  if (hasRealCover(venue.image)) return venue.image
  const text = `${venue.cuisine ?? ''} ${venue.name ?? ''}`.normalize('NFC')
  const images = CUISINE_IMAGES.find(([pattern]) => pattern.test(text))?.[1] ?? DEFAULT_IMAGES
  return images[hash(String(venue.id)) % images.length]
}
