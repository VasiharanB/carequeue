// The live clinic on the real clock: a new patient books, staff run the queue.
// Needs a server with LIVE_CLINIC=true, and a doctor at work right now (see backend/clinic/people.py).
// Run: STAFF_PASSWORD=... node e2e/live.mjs <address> [folder]
// It makes one patient account and one booking with a made-up name and number.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const { chromium } = createRequire(new URL('../frontend/', import.meta.url))('playwright-core')
const [base, shots] = process.argv.slice(2)
const password = process.env.STAFF_PASSWORD
if (shots) mkdirSync(shots, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME })
const problems = []
const person = async (width) => {
  const context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'en-IN', reducedMotion: 'reduce' })
  context.setDefaultTimeout(30000)
  const page = await context.newPage()
  page.on('pageerror', (e) => problems.push(e.message))
  return page
}
const began = Date.now()
const ok = (text) => console.log('ok ', text, `${((Date.now() - began) / 1000).toFixed(0)} s`)
const shot = async (page, name) => {
  if (!shots) return
  await page.evaluate(() => document.querySelectorAll('img').forEach((i) => { i.loading = 'eager' }))
  await page.waitForTimeout(400)
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) problems.push(`${name} scrolls sideways`)
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true })
}
try {
  const patient = await person(390)
  const web = await person(1440)
  await web.goto(base)
  await web.getByRole('heading', { name: 'Dr. Vasiharan B' }).first().waitFor()
  for (const name of ['Dr. Mohammed Shameem S', 'Dr. Sivaram S']) await web.getByRole('heading', { name }).first().waitFor()
  const text = await web.locator('body').innerText()
  if (!text.includes('Student project, not a real clinic')) throw new Error('The project note is missing')
  if (/Arun Kumar|Nila Raman|Kavya|demo/i.test(text)) throw new Error('Demo content is showing')
  if (/\d{10}/.test(text)) throw new Error('A phone number is public')
  await shot(web, 'web-home')
  for (const path of ['doctors', 'guide']) { await web.goto(`${base}/${path}`); await web.getByRole('heading', { level: 1 }).waitFor(); await web.waitForTimeout(600); await shot(web, `web-${path}`) }
  ok('the three doctors, the project note, no demo content and no phone numbers')

  const doctors = await (await fetch(`${base}/api/doctors`)).json()
  const working = doctors.find((d) => d.today === 'in' && d.free.length)
  if (!working) throw new Error('No doctor is at work with a free time right now. Run this in clinic hours.')
  await patient.goto(`${base}/book/${working.id}`)
  await patient.getByRole('button', { name: /^\d+:\d\d\s[AP]M$/ }).first().click()
  await shot(patient, 'phone-book')
  await patient.getByRole('button', { name: 'New here? Create an account' }).click()
  const number = `99${String(Date.now()).slice(-8)}`
  await patient.getByLabel('Your name').fill('Test Visitor')
  await patient.getByLabel('Phone number').fill(number)
  await patient.getByLabel('Password').fill(`visitor-${number}`)
  await shot(patient, 'phone-register')
  await patient.getByRole('button', { name: 'Create account' }).click()
  await patient.getByRole('button', { name: /^Save and book|^Book/ }).click()
  await patient.waitForURL('**/visit/*')
  await shot(patient, 'phone-booked')
  ok('a new patient made an account and booked')

  const desk = await person(1440)
  await desk.goto(`${base}/staff`)
  await desk.getByLabel('Username').fill('reception')
  await desk.getByLabel('Password').fill(password)
  await shot(desk, 'staff-signin')
  await desk.getByRole('button', { name: 'Sign in' }).click()
  const column = desk.getByRole('region', { name: working.name })
  await column.waitFor()
  await shot(desk, 'staff-board')
  await desk.getByRole('link', { name: 'Check-in', exact: true }).click()
  await desk.getByLabel('Token or name').fill('Test Visitor')
  await desk.getByRole('link', { name: number }).first().waitFor()
  await shot(desk, 'staff-checkin')
  await desk.getByRole('button', { name: /^Check in token/ }).first().click()
  await patient.getByText('Your place in the queue').first().waitFor()
  await shot(patient, 'phone-visit')
  ok('reception sees the number, checks them in, and the phone updates')

  await desk.goto(`${base}/staff`)
  const label = column.getByRole('button', { name: /^(Call token|They came in|Visit finished)/ })
  const token = (await patient.getByText(/^Your token is \d+|Your token is \d+\.$/).first().innerText()).match(/Your token is (\d+)/)[1]
  for (let i = 0; i < 90; i++) {
    const step = await label.first().innerText()
    await label.first().click()
    if (step === `Call token ${token}`) break
    await desk.waitForFunction(([name, old]) => {
      const now = [...document.querySelectorAll(`section[aria-label="${name}"] button`)].map((b) => b.innerText)
      return !now.includes(old)
    }, [working.name, step])
  }
  await patient.getByText(/It’s your turn|Go in now|Go to Room/).first().waitFor()
  await shot(patient, 'phone-turn')
  ok('staff called everyone in order, up to this patient')
  await column.getByRole('button', { name: 'They came in' }).click()
  await column.getByRole('button', { name: 'Visit finished' }).click()
  await patient.getByText(/finished|all done|How did/i).first().waitFor()
  ok('the visit finished')

  const admin = await person(1440)
  await admin.goto(`${base}/staff/admin`)
  await admin.getByLabel('Username').fill('admin')
  await admin.getByLabel('Password').fill(password)
  await admin.getByRole('button', { name: 'Sign in' }).click()
  await admin.getByRole('button', { name: 'Sign out' }).waitFor()
  await admin.goto(`${base}/staff/admin`)
  await admin.getByRole('heading', { name: 'Setup' }).waitFor()
  await shot(admin, 'staff-admin')
  await admin.goto(`${base}/staff/report`)
  await admin.getByRole('heading', { level: 1 }).waitFor()
  await admin.waitForTimeout(600)
  await shot(admin, 'staff-report')
  ok('admin sees which settings are in place')
  if (problems.length) throw new Error(problems.join('\n'))
  console.log('All live steps passed.')
} catch (error) {
  console.log('FAILED', error.message)
  if (shots) for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${shots}/failed-${i}.png`, fullPage: true })
  process.exitCode = 1
}
await browser.close()
