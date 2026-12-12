// Shared helpers for the new-user browser tests.
// Run: node --test e2e/            (against a local build on :5173 and API on :8000)
//      E2E_URL=https://terrasentinel-zeta.vercel.app node --test e2e/   (against the live site)
import { createRequire } from 'node:module'

// Use the Playwright already installed on the machine (found through require, not import)
const { chromium } = createRequire(import.meta.url)('playwright')

export const BASE = (process.env.E2E_URL || 'http://localhost:5173').replace(/\/$/, '')

// The inputs a new user chose for this walkthrough
export const USER = {
  email: 'newuser.test@example.com',
  password: `Tst-${Math.random().toString(36).slice(2, 10)}!9`,
  role: 'researcher',
  budgetRupees: 2_500_000,
  priority: 'Impact',
}

// API calls that are allowed to fail on a public copy (no database or not signed in)
const EXPECTED_API_FAILURES = [/\/api\/optimisation\/scenarios.* 40[13]$/]

let browser
export async function launch() {
  browser ??= await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  return browser
}
export async function close() {
  await browser?.close()
  browser = undefined
}

/** A fresh visitor: new context (empty storage), with every error on the page recorded. */
export async function newVisitor(opts = {}) {
  const b = await launch()
  const context = await b.newContext({ viewport: { width: 1440, height: 900 }, ...opts })
  const page = await context.newPage()
  const problems = []
  page.on('pageerror', (e) => problems.push(`page crashed: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    const t = m.text()
    // Failed requests are judged below by URL, not by this generic console line
    if (/Failed to load resource/.test(t)) return
    problems.push(`console error: ${t.slice(0, 200)}`)
  })
  page.on('response', (r) => {
    const url = r.url()
    if (!/\/api\//.test(url) || r.status() < 400) return
    const line = `${url.replace(/^https?:\/\/[^/]+/, '')} ${r.status()}`
    if (!EXPECTED_API_FAILURES.some((re) => re.test(line))) problems.push(`API failed: ${line}`)
  })
  return { context, page, problems }
}

/** Open the demo the way a new visitor would: from the sign-in page. */
export async function enterDemo(page, role = USER.role) {
  await page.goto(`${BASE}/login`)
  await page.locator('#demo-role').selectOption(role)
  await page.getByRole('button', { name: 'Open demo' }).click()
  await page.waitForURL(/\/explore$/)
}

/** Switch the view the way a user would, with the toggle in the top bar. */
export async function useTechnicalView(page) {
  await page.getByRole('button', { name: 'Technical', exact: true }).first().click()
}
