import { check } from 'k6'
import exec from 'k6/execution'
import http from 'k6/http'

const port = __ENV.PERF01_PORT || '58498'
if (!/^\d{1,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535) {
  throw new Error('PERF01_PORT must be a local TCP port from 1024 through 65535')
}
const origin = 'http://127.0.0.1:' + port
const smoke = __ENV.PERF01_SMOKE === '1'
const common = 'q=' + encodeURIComponent('Bếp Sài Gòn') +
  '&min_budget=150000&max_budget=350000&party_size=6&private_room=true&sort=price_asc'
const queries = {
  browse: '/api/venues?exclude_demo=true',
  search_vi: '/api/venues?' + common + '&district=' +
    encodeURIComponent('Quận 1') + '&cuisine=' + encodeURIComponent('Ẩm thực Việt'),
  search_en: '/api/venues?' + common + '&district=' +
    encodeURIComponent('District 1') + '&cuisine=Vietnamese',
  facets: '/api/venues/filters?exclude_demo=true',
}

export const options = {
  discardResponseBodies: true,
  maxRedirects: 0,
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
  scenarios: {
    discovery: {
      executor: 'constant-arrival-rate',
      rate: smoke ? 10 : 50,
      timeUnit: '1s',
      duration: smoke ? '10s' : '5m',
      preAllocatedVUs: smoke ? 15 : 300,
      maxVUs: smoke ? 30 : 300,
      gracefulStop: '6s',
    },
  },
  thresholds: {
    'http_reqs{scenario:discovery}': [smoke ? 'count>=100' : 'count>=15000'],
    'http_req_failed{scenario:discovery}': ['rate==0'],
    'http_req_duration{scenario:discovery}': ['p(95)<=300'],
    dropped_iterations: ['count==0'],
    checks: ['rate==1'],
    'http_req_duration{name:browse}': ['p(95)<=300'],
    'http_req_duration{name:search_vi}': ['p(95)<=300'],
    'http_req_duration{name:search_en}': ['p(95)<=300'],
    'http_req_duration{name:facets}': ['p(95)>=0'],
    'http_req_duration{name:detail}': ['p(95)>=0'],
  },
}

export function setup() {
  const getJson = (path) => {
    const response = http.get(origin + path, { responseType: 'text' })
    if (response.status !== 200) throw new Error('Preflight failed for ' + path)
    return response.json()
  }

  const catalog = getJson(queries.browse)
  const vietnamese = getJson(queries.search_vi)
  const english = getJson(queries.search_en)
  const facets = getJson(queries.facets)
  const detail = getJson('/api/venues/perf01-1000')
  if (
    catalog.total !== 1000 || facets.total_approved_venues !== 1000 ||
    catalog.items.some((item) => !item.is_sample || !item.sample_label.includes('F3 PERF-01')) ||
    !vietnamese.total || vietnamese.total !== english.total ||
    vietnamese.items.map((item) => item.id).join() !== english.items.map((item) => item.id).join() ||
    detail.slug !== 'perf01-1000' || !detail.dishes.length
  ) {
    throw new Error('Expected exactly 1,000 labeled venues, equivalent bilingual filters and a menu')
  }
}

const mix = ['browse', 'search_vi', 'browse', 'search_en', 'facets',
  'browse', 'search_vi', 'browse', 'search_en', 'detail']

export default function () {
  const iteration = exec.scenario.iterationInTest
  const kind = mix[iteration % mix.length]
  const slug = 'perf01-' + String((Math.floor(iteration / mix.length) % 1000) + 1).padStart(4, '0')
  const path = kind === 'detail' ? '/api/venues/' + slug : queries[kind]
  const response = http.get(origin + path, { tags: { name: kind }, timeout: '5s' })
  check(response, { 'HTTP 200': (result) => result.status === 200 })
}

export function handleSummary(data) {
  return { stdout: JSON.stringify(data, null, 2) + '\n' }
}
