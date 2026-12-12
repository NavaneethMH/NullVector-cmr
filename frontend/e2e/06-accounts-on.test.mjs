// The site with Supabase sign-in switched on. Supabase itself is replaced by fake replies.
// Needs a build made with VITE_SUPABASE_URL=https://fake-project.supabase.co, served at E2E_ACCOUNTS_URL.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { close, newVisitor, USER } from './helpers.mjs'

after(close)
const BASE = (process.env.E2E_ACCOUNTS_URL || 'http://localhost:5174').replace(/\/$/, '')
const skip = !process.env.E2E_ACCOUNTS_URL && !process.env.E2E_ACCOUNTS_LOCAL

test('with accounts on, visitors can still try the demo', { skip }, async () => {
  const { page, problems } = await newVisitor()
  await page.goto(`${BASE}/login`)
  await page.getByRole('button', { name: 'Open demo' }).click()
  await page.waitForURL(/\/explore$/)
  assert.deepEqual(problems, [])
})

test('signing up when Supabase asks for email confirmation tells the person to check their email', { skip }, async () => {
  const { page, problems } = await newVisitor()
  // Fake Supabase: account created, but no session until the email is confirmed
  let signupUrl = ''
  await page.route('**/auth/v1/signup**', (route) => (signupUrl = route.request().url()) &&
    route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ id: 'u-1', email: USER.email, confirmation_sent_at: new Date().toISOString(), identities: [{}] }) }))
  await page.goto(`${BASE}/register`)
  await page.getByLabel('Email').fill(USER.email)
  await page.getByLabel('Password', { exact: true }).fill(USER.password)
  await page.getByRole('button', { name: 'Create account' }).click()
  const msg = page.getByRole('status').filter({ hasText: /email/i })
  await msg.waitFor({ timeout: 5000 })
  assert.match(await msg.innerText(), /check your email|confirm/i)
  // The confirmation link should bring them back to this site's sign-in page, not localhost
  assert.match(decodeURIComponent(signupUrl), new RegExp(`redirect_to=${BASE}/login`))
  assert.deepEqual(problems, [])
})
