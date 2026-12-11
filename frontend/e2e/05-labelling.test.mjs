// A researcher opens the MineRegen labelling tool.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { BASE, close, enterDemo, newVisitor, useTechnicalView } from './helpers.mjs'

after(close)

test('Labelling: shows a point on close-up imagery and how far training is from ready', async () => {
  const { page, problems } = await newVisitor()
  await enterDemo(page)
  await useTechnicalView(page)
  await page.goto(`${BASE}/mineregen/labelling`)
  await page.getByRole('heading', { name: /label land cover/i }).waitFor()
  await page.getByText(/point MR-\d+/i).first().waitFor()
  // Progress toward the 50-per-class-per-split rule, as a table
  await page.getByRole('table', { name: /verified points/i }).waitFor()
  await page.getByText(/of 50/).first().waitFor()
  // On a copy without real accounts, labels cannot be saved, and the page says why
  await page.getByText(/needs real accounts|signed-in/i).first().waitFor()
  assert.equal(await page.getByRole('button', { name: 'Water', exact: true }).isDisabled(), true)
  assert.deepEqual(problems, [])
})

test('Labelling: reachable from MineRegen in Technical view', async () => {
  const { page, problems } = await newVisitor()
  await enterDemo(page)
  await useTechnicalView(page)
  await page.goto(`${BASE}/mineregen`)
  await page.getByRole('link', { name: /help label/i }).click()
  await page.waitForURL(/\/mineregen\/labelling$/)
  assert.deepEqual(problems, [])
})
