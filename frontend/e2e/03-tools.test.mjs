// A new researcher uses the tools: Trends, Optimise, TerraScan, About, and a wrong address.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { BASE, close, enterDemo, newVisitor, USER, useTechnicalView } from './helpers.mjs'

after(close)

const PHOTO = fileURLToPath(new URL('./fixtures/ballari-site-photo.jpg', import.meta.url)) // GPS: 15.17 N, 76.67 E
const RAW_CODE = /[A-Z]{3,}_[A-Z_]{3,}/ // e.g. REQUIRES_VISUAL_REVIEW

async function researcher(path) {
  const v = await newVisitor()
  await enterDemo(v.page)
  await useTechnicalView(v.page)
  if (path) await v.page.goto(`${BASE}${path}`)
  return v
}

test('Trends: the real mine forecast shows how fresh it is and how it was tested', async () => {
  const { page, problems } = await researcher('/trends')
  await page.getByRole('heading', { name: /mapped mine near Ballari/ }).waitFor()
  await page.getByText(/Latest clear satellite pass/).first().waitFor()
  await page.getByRole('heading', { name: 'Benchmark' }).first().waitFor()
  await page.getByRole('heading', { name: /methane around the mittaganahalli landfill/i }).waitFor()
  await page.getByText(/not shown: on the unseen test year/i).first().waitFor()
  assert.doesNotMatch(await page.locator('main').innerText(), /NaN|undefined/)
  assert.deepEqual(problems, [])
})

test('Optimise: a ₹25 lakh budget with impact first stays within budget and explains choices', async () => {
  const { page, problems } = await researcher('/optimise')
  await page.getByLabel('Budget (₹)').fill(String(USER.budgetRupees))
  for (const k of ['urgency', 'confidence', 'feasibility']) await page.getByLabel(k, { exact: true }).fill('1')
  await page.getByLabel(USER.priority.toLowerCase(), { exact: true }).fill('5')
  assert.equal(await page.getByLabel('impact', { exact: true }).inputValue(), '5')
  const allocated = await page.locator('dt:has-text("Allocated") + dd, :text("Allocated") >> xpath=following-sibling::*[1]').first().innerText()
  // The figure is written twice: once on screen, once for screen readers
  const rupees = Number(allocated.split('\n')[0].replace(/[^\d]/g, ''))
  assert.ok(rupees > 0 && rupees <= USER.budgetRupees, `allocated ${allocated} should be within the budget`)
  await page.getByText(/strong impact/i).first().waitFor()
  assert.deepEqual(problems, [])
})

test('Optimise: saving a scenario on the public copy is explained, not broken', async () => {
  const { page, problems } = await researcher('/optimise')
  await page.getByRole('heading', { name: 'Saved scenarios' }).waitFor()
  const name = page.getByLabel('Scenario name')
  if (await name.count()) {
    await name.fill('25 lakh, impact first')
    await page.getByRole('button', { name: 'Save scenario' }).click()
    await page.getByRole('status').or(page.getByRole('alert')).first().waitFor()
  } else {
    await page.getByText(/saving is turned off|sign in to save/i).first().waitFor()
  }
  assert.deepEqual(problems, [])
})

test('TerraScan: a GPS photo at the right place is screened in plain words', async () => {
  const { page, problems } = await researcher('/terrascan')
  await page.getByLabel('Photo', { exact: true }).setInputFiles(PHOTO)
  await page.getByLabel('Latitude').fill('15.17')
  await page.getByLabel('Longitude').fill('76.67')
  await page.getByLabel(/where the photo was taken/).check()
  await page.getByRole('button', { name: 'Screen photo' }).click()
  await page.getByRole('heading', { name: 'Screening result' }).waitFor()
  await page.getByText(/Nearest monitored site/).waitFor()
  assert.doesNotMatch(await page.locator('main').innerText(), RAW_CODE, 'statuses should be words, not codes')
  // The user is told plainly whether their photo was kept
  await page.getByText(/photo was not kept|stored privately/i).first().waitFor({ timeout: 3000 })
  assert.deepEqual(problems, [])
})

test("TerraScan: when the photo's GPS disagrees with the typed location, the user is warned and can use it", async () => {
  const { page, problems } = await researcher('/terrascan')
  await page.getByLabel('Photo', { exact: true }).setInputFiles(PHOTO)
  // Leave whatever coordinates the page starts with, as a hurried user would
  await page.getByLabel(/where the photo was taken/).check()
  await page.getByRole('button', { name: 'Screen photo' }).click()
  await page.getByRole('heading', { name: 'Screening result' }).waitFor()
  const warning = page.getByText(/photo's own GPS/i).first()
  await warning.waitFor({ timeout: 3000 })
  await page.getByRole('button', { name: /use the photo's location/i }).click()
  assert.equal(await page.getByLabel('Latitude').inputValue(), '15.17')
  assert.equal(await page.getByLabel('Longitude').inputValue(), '76.67')
  assert.deepEqual(problems, [])
})

test('TerraScan: forgetting the tick box or mistyping a latitude gets a plain message', async () => {
  const { page, problems } = await researcher('/terrascan')
  await page.getByLabel('Photo', { exact: true }).setInputFiles(PHOTO)
  await page.getByRole('button', { name: 'Screen photo' }).click()
  assert.match(await page.getByRole('alert').first().innerText(), /tick|confirm/i)
  await page.getByLabel('Latitude').fill('150.17')
  await page.getByLabel(/where the photo was taken/).check()
  await page.getByRole('button', { name: 'Screen photo' }).click()
  const msg = await page.getByRole('alert').first().innerText()
  assert.doesNotMatch(msg, /\[object|undefined/, `message: ${msg}`)
  assert.match(msg, /latitude/i)
  // A rejected bad entry is expected, not a fault
  assert.deepEqual(problems.filter((p) => !/terrascan\/screen 4(00|22)/.test(p)), [])
})

test('About and a mistyped address both work', async () => {
  const { page, problems } = await researcher('/about')
  await page.getByRole('heading', { name: /data sources, methods and limits/i }).waitFor()
  await page.goto(`${BASE}/methane-map`)
  await page.getByRole('heading', { name: 'This page does not exist' }).waitFor()
  await page.getByRole('link', { name: 'Go to Explore' }).click()
  await page.waitForURL(/\/explore$/)
  assert.deepEqual(problems, [])
})

test('Optimise: a mistyped budget gets a plain message, not a code', async () => {
  const { page, problems } = await researcher('/optimise')
  await page.getByLabel('Budget (₹)').fill('-5')
  await page.waitForTimeout(1500)
  const text = await page.locator('main').innerText()
  assert.doesNotMatch(text, /\[object|undefined|NaN/, 'the page should not show broken values')
  assert.deepEqual(problems.filter((p) => !/optimisation\/(allocate|sweep) 4(00|22)/.test(p)), [])
})
