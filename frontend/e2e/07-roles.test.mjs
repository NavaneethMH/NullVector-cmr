// What each role may see and use.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { BASE, close, enterDemo, newVisitor } from './helpers.mjs'

after(close)

test('citizens do not see Optimise, and cannot open it by its address', async () => {
  const { page, problems } = await newVisitor()
  await enterDemo(page, 'citizen')
  assert.equal(await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Optimise' }).count(), 0)
  await page.goto(`${BASE}/overview`)
  await page.getByRole('heading', { name: 'Highest-ranked fixes' }).waitFor()
  assert.equal(await page.getByRole('link', { name: /change budget or priorities/i }).count(), 0)
  await page.goto(`${BASE}/optimise`)
  await page.getByRole('heading', { name: /researchers/i }).waitFor()
  assert.deepEqual(problems, [])
})

test('researchers see and use Optimise', async () => {
  const { page, problems } = await newVisitor()
  await enterDemo(page, 'researcher')
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Optimise' }).click()
  await page.getByLabel('Budget (₹)').waitFor()
  assert.deepEqual(problems, [])
})
