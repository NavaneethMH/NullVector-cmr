// A new visitor arrives, tries to register and sign in, then uses the demo.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { BASE, close, enterDemo, newVisitor, USER, useTechnicalView } from './helpers.mjs'

after(close)

// Words that belong to developers, not to someone signing up
const JARGON = /supabase|VITE_|configure|env(ironment)? var|undefined|null|\[object/i

test('the welcome page loads cleanly and leads into the site', async () => {
  const { page, problems } = await newVisitor()
  await page.goto(`${BASE}/`)
  await assert.doesNotReject(page.getByRole('heading', { level: 1 }).first().waitFor())
  const enter = page.getByRole('button').or(page.getByRole('link')).filter({ hasText: /explore|start|open|enter|demo/i }).first()
  await enter.click()
  await page.waitForURL(/\/(explore|login)/)
  assert.deepEqual(problems, [])
})

test('registering explains plainly what to do when accounts are not available', async () => {
  const { page, problems } = await newVisitor()
  await page.goto(`${BASE}/register`)
  await page.getByLabel('Email').fill(USER.email)
  await page.getByLabel('Password', { exact: true }).fill(USER.password)
  await page.getByLabel('I am a').selectOption(USER.role)
  await page.getByRole('button', { name: /create account|sign up|register/i }).click()
  const message = page.getByRole('alert').or(page.getByRole('status')).first()
  await message.waitFor()
  const text = await message.innerText()
  assert.doesNotMatch(text, JARGON, `message shown to a new user: "${text}"`)
  // A way forward, not a dead end
  await assert.doesNotReject(page.getByRole('link', { name: /demo/i }).or(page.getByRole('button', { name: /demo/i })).first().waitFor({ timeout: 3000 }))
  assert.deepEqual(problems, [])
})

test('signing in explains plainly what to do when accounts are not available', async () => {
  const { page, problems } = await newVisitor()
  await page.goto(`${BASE}/login`)
  await page.getByLabel('Email').fill(USER.email)
  await page.getByLabel('Password', { exact: true }).fill(USER.password)
  await page.getByRole('button', { name: /^sign in$/i }).click()
  const message = page.getByRole('alert').first()
  await message.waitFor()
  const text = await message.innerText()
  assert.doesNotMatch(text, JARGON, `message shown to a new user: "${text}"`)
  assert.deepEqual(problems, [])
})

test('the demo opens as the chosen role, and the view can be switched to Technical', async () => {
  const { page, problems } = await newVisitor()
  await enterDemo(page)
  await assert.doesNotReject(page.getByText(/researcher \(demo\)/i).first().waitFor())
  await useTechnicalView(page)
  assert.equal(await page.getByRole('button', { name: 'Technical', exact: true }).first().getAttribute('aria-pressed'), 'true')
  assert.deepEqual(problems, [])
})

test('signing out locks the pages again', async () => {
  const { page, problems } = await newVisitor()
  await enterDemo(page)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.goto(`${BASE}/overview`)
  await page.waitForURL(/\/login/)
  assert.deepEqual(problems, [])
})

test('when accounts are not available, the sign-up page says so before the form is filled in', async () => {
  const { page, problems } = await newVisitor()
  await page.goto(`${BASE}/register`)
  // Before typing anything: the notice and a way to the demo are already visible
  await assert.doesNotReject(page.getByText(/accounts are not available/i).first().waitFor({ timeout: 3000 }))
  await assert.doesNotReject(page.getByRole('link', { name: /try the demo/i }).first().waitFor({ timeout: 3000 }))
  assert.deepEqual(problems, [])
})
