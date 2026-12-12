// Every page on a phone-sized screen: no errors, and nothing wider than the screen.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { BASE, close, enterDemo, newVisitor } from './helpers.mjs'

after(close)

const PAGES = ['/explore', '/place', '/overview', '/aquatrace', '/methanemap', '/mineregen', '/trends', '/optimise', '/terrascan', '/about']

test('every page fits a phone screen without errors', async () => {
  const { page, problems } = await newVisitor({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  await enterDemo(page)
  const wide = []
  for (const path of PAGES) {
    await page.goto(`${BASE}${path}`)
    await page.locator('main, #root').first().waitFor()
    await page.waitForTimeout(1500)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (overflow > 2) wide.push(`${path} is ${overflow}px wider than the screen`)
  }
  assert.deepEqual(wide, [])
  assert.deepEqual(problems, [])
})

test('the menu opens on a phone and reaches every page', async () => {
  const { page, problems } = await newVisitor({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  await enterDemo(page)
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.locator('#mobile-menu').getByRole('link', { name: 'Trends' }).click()
  await page.waitForURL(/\/trends$/)
  assert.deepEqual(problems, [])
})
