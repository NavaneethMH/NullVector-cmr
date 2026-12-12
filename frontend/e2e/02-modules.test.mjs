// A new researcher explores the map pages: Explore, Overview, AquaTrace, MethaneMap, MineRegen.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { BASE, close, enterDemo, newVisitor, useTechnicalView } from './helpers.mjs'

after(close)

async function researcher() {
  const v = await newVisitor()
  await enterDemo(v.page)
  await useTechnicalView(v.page)
  return v
}

test('Explore: picking a site in the list opens its details, then its module page', async () => {
  const { page, problems } = await researcher()
  await page.locator('aside').getByRole('button', { name: /Bengaluru Urban Groundwater/ }).click()
  const open = page.getByRole('button', { name: /open in aquatrace/i })
  await open.waitFor()
  await open.click()
  await page.waitForURL(/\/aquatrace$/)
  await page.getByRole('heading', { name: 'AquaTrace' }).waitFor()
  assert.deepEqual(problems, [])
})

test('Overview: each module shows a figure and the top fixes are listed', async () => {
  const { page, problems } = await researcher()
  await page.getByRole('link', { name: 'Overview', exact: true }).first().click()
  await page.getByRole('heading', { name: 'Highest-ranked fixes' }).waitFor()
  for (const m of ['AquaTrace', 'MethaneMap', 'MineRegen']) {
    await page.getByRole('heading', { name: m, exact: true }).first().waitFor()
  }
  const body = await page.locator('main').innerText()
  assert.doesNotMatch(body, /NaN|undefined|\[object/)
  assert.deepEqual(problems, [])
})

test('AquaTrace: recolour, filter, and inspect a well', async () => {
  const { page, problems } = await researcher()
  await page.goto(`${BASE}/aquatrace`)
  await page.getByText(/wells above a limit/).waitFor()
  await page.getByLabel('Colour wells by').selectOption({ index: 2 })
  // Use whichever status chips this colouring shows
  const firstChip = page.getByRole('group', { name: /show or hide wells by status/i }).getByRole('button').first()
  await firstChip.click()
  assert.equal(await firstChip.getAttribute('aria-pressed'), 'false', 'a status chip should show it is switched off')
  await firstChip.click()
  await page.locator('aside ul button').first().click()
  await page.getByText(/the tick on each bar is the permissible limit/i).waitFor()
  assert.deepEqual(problems, [])
})

test('AquaTrace: a first-time uploader is told which columns the file needs', async () => {
  const { page, problems } = await researcher()
  await page.goto(`${BASE}/aquatrace`)
  await page.getByText(/wells above a limit/).waitFor()
  await assert.doesNotReject(page.getByText(/well_id, lat, lon, sample_date/).first().waitFor({ timeout: 3000 }))
  assert.deepEqual(problems, [])
})

test('AquaTrace: a real lab file with only some tests uploads and is analysed', async () => {
  const { page, problems } = await researcher()
  await page.goto(`${BASE}/aquatrace`)
  await page.getByText(/wells above a limit/).waitFor()
  const csv = 'well_id,lat,lon,sample_date,nitrate,fluoride\nLAB-1,12.97,77.59,2026-11-02,52,1.7\nLAB-2,12.99,77.61,2026-11-02,20,0.6\n'
  await page.locator('input[type="file"]').setInputFiles({ name: 'lab-results.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await page.getByText('Your uploaded wells').waitFor()
  await page.getByText(/of 2 wells above a limit/).waitFor()
  assert.deepEqual(problems, [])
})

test('AquaTrace: a broken file gets a message that says how to fix it', async () => {
  const { page, problems } = await researcher()
  await page.goto(`${BASE}/aquatrace`)
  await page.getByText(/wells above a limit/).waitFor()
  const csv = 'well_id,lat,lon,sample_date,nitrate\nLAB-1,12.97,77.59,2026-11-02,BDL\n'
  await page.locator('input[type="file"]').setInputFiles({ name: 'lab-results.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  const alert = page.getByRole('alert').filter({ hasText: /row 2/i })
  await alert.waitFor()
  assert.match(await alert.innerText(), /nitrate.*BDL.*blank/i)
  // The 400 is the expected answer to a bad file, not a fault
  assert.deepEqual(problems.filter((p) => !/aquatrace\/upload 400/.test(p)), [])
})

test('MethaneMap: play through the days, then jump to a flagged day', async () => {
  const { page, problems } = await researcher()
  await page.goto(`${BASE}/methanemap`)
  await page.getByText(/measured days flagged/).waitFor()
  const slider = page.getByRole('slider').first()
  const before = await slider.inputValue()
  await page.getByRole('button', { name: 'Play' }).click()
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: 'Pause' }).click()
  assert.notEqual(await slider.inputValue(), before, 'playing should move to later days')
  const chip = page.locator('aside').getByRole('button', { name: /\d{4}/ }).first()
  await chip.click()
  await page.getByText('Flagged', { exact: true }).first().waitFor()
  // The live methane panel: real data, and the forecast withheld with its reason
  await page.getByLabel('Live satellite data').getByText(/not shown: on the unseen test year/i).waitFor()
  assert.deepEqual(problems, [])
})

test('MineRegen: switch views, move the swipe handle with the keyboard, show the real mine', async () => {
  const { page, problems } = await researcher()
  await page.goto(`${BASE}/mineregen`)
  await page.getByText(/ha lost green cover/).waitFor()
  await page.getByRole('button', { name: 'Change only' }).click()
  await page.getByRole('button', { name: /Compare \d{4} and \d{4}/ }).click()
  const handle = page.getByRole('slider', { name: /compare|swipe|divider/i })
  await handle.focus()
  const v0 = Number(await handle.getAttribute('aria-valuenow'))
  await page.keyboard.press('ArrowRight')
  assert.ok(Number(await handle.getAttribute('aria-valuenow')) > v0, 'the arrow key should move the handle')
  await page.getByRole('button', { name: 'Show the real mine on the map' }).click()
  await page.getByRole('button', { name: 'Back to the demo site' }).click()
  assert.deepEqual(problems, [])
})
