// Trends: choose past, present or future for each series.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { BASE, close, enterDemo, newVisitor } from './helpers.mjs'

after(close)

test('Trends can show the past, the present, or the future of each series', async () => {
  const { page, problems } = await newVisitor()
  await enterDemo(page)
  await page.goto(`${BASE}/trends`)
  const mine = page.getByRole('region', { name: /mapped mine near Ballari/ })
  const filter = mine.getByRole('group', { name: /time/i })
  await filter.waitFor()
  // Present: the latest measured month, as a figure
  await filter.getByRole('button', { name: 'Present' }).click()
  assert.equal(await filter.getByRole('button', { name: 'Present' }).getAttribute('aria-pressed'), 'true')
  await mine.getByText(/latest measured month \(/i).waitFor()
  // Future: the forecast months
  await filter.getByRole('button', { name: 'Future' }).click()
  await mine.getByText(/forecast for the next 6 months/i).waitFor()
  // Past: measured history only, no forecast line
  await filter.getByRole('button', { name: 'Past' }).click()
  await mine.getByText(/measured history/i).waitFor()
  // Methane's future is withheld, and the filter says why
  const methane = page.getByRole('region', { name: /methane around/i })
  await methane.getByRole('group', { name: /time/i }).getByRole('button', { name: 'Future' }).click()
  await methane.getByText(/not shown: on the unseen test year/i).first().waitFor()
  assert.deepEqual(problems, [])
})
