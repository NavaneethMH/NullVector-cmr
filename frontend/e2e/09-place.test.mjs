// Check any place: use my location, or click the map. The /api/place replies are faked here;
// the real services are exercised separately.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { BASE, close, enterDemo, newVisitor } from './helpers.mjs'

after(close)

const HOME = { latitude: 12.9716, longitude: 77.5946 }
const fast = (lat, lon) => ({
  location: { lat, lon }, generated_at: '2026-12-12T01:00:00Z',
  imagery: { item: 'S2C_TEST', date: '2026-11-23', cloud_pct: 0.0, source: 'test',
    tiles: 'https://planetarycomputer.microsoft.com/api/data/v1/item/tiles/WebMercatorQuad/{z}/{x}/{y}@1x?collection=sentinel-2-l2a&item=S2C_TEST' },
  vegetation: { evidence: 'OBSERVED', area: '1 km square around the point', note: 'NDVI note',
    recent: { date: '2026-11-23', value: 0.42, clear_fraction: 1 }, year_ago: { date: '2025-11-10', value: 0.22, clear_fraction: 1 },
    change: 0.2, series: [{ date: '2026-06-01', value: 0.3, clear_fraction: 1 }, { date: '2026-11-23', value: 0.42, clear_fraction: 1 }] },
  groundwater: { available: false, reason: 'Groundwater quality cannot be measured by satellite.' },
  future: { available: false, reason: 'No forecast is given for an arbitrary place.' },
  limitations: ['Area, not a point.'],
})
const methane = (lat, lon) => ({ location: { lat, lon }, methane: { available: true, evidence: 'OBSERVED', window_days: 30,
  days_with_a_reading: 4, site_ppb: 1959.8, regional_ppb: 1956.8, local_excess_ppb: 2.4, readings: [], note: 'pixel note' } })

async function fakeApi(page, calls) {
  await page.route('**/api/place?**', (route) => {
    const u = new URL(route.request().url())
    const lat = Number(u.searchParams.get('lat')), lon = Number(u.searchParams.get('lon'))
    calls.push({ lat, lon, parts: u.searchParams.get('parts') })
    const body = u.searchParams.get('parts') === 'methane' ? methane(lat, lon) : fast(lat, lon)
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  })
  await page.route('**/item/tiles/**', (route) => route.fulfill({ status: 204 }))
}

test('Use my location shows imagery, land, methane and an honest groundwater note', async () => {
  const { page, problems } = await newVisitor({ geolocation: HOME, permissions: ['geolocation'] })
  const calls = []
  await enterDemo(page, 'citizen')
  await fakeApi(page, calls)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My place' }).click()
  await page.getByRole('button', { name: /use my location/i }).click()
  await page.getByText(/latest clear image: 23 Nov 2026/i).waitFor()
  await page.getByRole('heading', { name: /land and vegetation/i }).waitFor()
  await page.getByText('0.42').first().waitFor()
  await page.getByRole('heading', { name: /methane/i }).waitFor()
  await page.getByText(/4 days with a reading/i).waitFor()
  await page.getByText(/groundwater quality cannot be measured by satellite/i).waitFor()
  assert.equal(calls[0].lat, 12.9716)
  assert.ok(calls.some((c) => c.parts === 'methane'), 'methane is asked for separately')
  assert.deepEqual(problems, [])
})

test('Past, present and future: the future says why there is none', async () => {
  const { page, problems } = await newVisitor({ geolocation: HOME, permissions: ['geolocation'] })
  await enterDemo(page, 'citizen')
  await fakeApi(page, [])
  await page.goto(`${BASE}/place`)
  await page.getByRole('button', { name: /use my location/i }).click()
  await page.getByRole('heading', { name: /land and vegetation/i }).waitFor()
  const filter = page.getByRole('group', { name: /time to show/i })
  await filter.getByRole('button', { name: 'Past' }).click()
  await page.getByText(/past year, one value per month/i).waitFor()
  await filter.getByRole('button', { name: 'Future' }).click()
  await page.getByText(/no forecast is given for an arbitrary place/i).waitFor()
  assert.deepEqual(problems, [])
})

test('Clicking anywhere on the map checks that place instead', async () => {
  const { page, problems } = await newVisitor()
  const calls = []
  await enterDemo(page, 'citizen')
  await fakeApi(page, calls)
  await page.goto(`${BASE}/place`)
  await page.locator('#place-map').click({ position: { x: 300, y: 200 } })
  await page.getByRole('heading', { name: /land and vegetation/i }).waitFor()
  assert.ok(calls.length >= 1 && Number.isFinite(calls[0].lat))
  assert.deepEqual(problems, [])
})
