// The public demo: two strangers at once, each in a clinic of their own.
// Needs a server started with PUBLIC_DEMO=true. Run: node e2e/public.mjs <address> [folder]
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const { chromium } = createRequire(new URL('../frontend/', import.meta.url))('playwright-core')
const [base, shots] = process.argv.slice(2)
if (shots) mkdirSync(shots, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME })
const wait = 45000 // A free host is slow.
const visitor = async (name) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-IN', reducedMotion: 'reduce' })
  context.setDefaultTimeout(wait)
  return { name, open: async (path) => { const page = await context.newPage(); await page.goto(base + path); return page } }
}
const see = (page, text) => page.getByText(text).first().waitFor()
const check = (value, text) => { if (!value) throw Error(text) }
try {
  const [a, b] = [await visitor('a'), await visitor('b')]
  const start = Date.now()
  const web = await a.open('/')
  await see(web, 'Dr. Arun Kumar')
  console.log(`ok  first visit makes a clinic, ${((Date.now() - start) / 1000).toFixed(1)} s`)
  check(!(await web.locator('input').count()), 'the public page asks for details')
  await web.getByRole('link', { name: 'Follow my turn' }).first().click()
  await see(web, 'Please don’t enter real details')
  check(!(await web.locator('input').count()), 'the sign-in page asks for details')
  if (shots) await web.screenshot({ path: `${shots}/public-sign-in.png`, fullPage: true })
  await web.getByRole('button', { name: 'Continue as Kavya' }).click()
  await web.getByRole('link', { name: 'I’ve reached the clinic' }).click()
  await web.getByRole('textbox').fill('CARE24')
  await web.getByRole('button', { name: 'Check in' }).click()
  await see(web, '3 people before you')
  const desk = await a.open('/staff')
  check(!(await desk.locator('input').count()), 'the public staff page asks for a password')
  await desk.getByRole('button', { name: 'Continue as Reception' }).click()
  await see(desk, 'Kavya S.')
  const other = await b.open('/staff')
  await other.getByRole('button', { name: 'Continue as Reception' }).click()
  await see(other, 'Queues now')
  await desk.getByRole('region', { name: 'Dr. Arun Kumar' }).getByRole('link', { name: 'Delay notice' }).click()
  await desk.getByRole('checkbox').check()
  await desk.getByRole('button', { name: 'Approve and send' }).click()
  await see(web, 'running about 40 minutes late')
  console.log('ok  live updates work inside one visitor’s clinic')
  await other.reload()
  await see(other, 'Queues now')
  check(!(await other.getByRole('region', { name: 'Dr. Arun Kumar' }).getByText('The delay is over').count()), 'visitor b sees visitor a’s delay')
  const both = await b.open('/demo')
  await both.getByRole('button', { name: 'Start the story again' }).click()
  await both.getByText('Clinic time 9:48 AM').waitFor()
  await web.reload()
  await see(web, 'running about 40 minutes late')
  console.log('ok  one visitor’s delay and reset do not touch the other')
  console.log('All public steps passed.')
} catch (error) {
  console.error('FAILED', error.message)
  process.exitCode = 1
} finally { await browser.close() }
