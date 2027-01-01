// The patient website on wide screens, the queue and day pictures, and page widths. Needs a running demo server.
// Run: node e2e/desktop.mjs [address] [folder for screenshots]
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const { chromium } = createRequire(new URL('../frontend/', import.meta.url))('playwright-core')

const base = process.argv[2] ?? 'http://127.0.0.1:8000'
const shots = process.argv[3]
if (shots) mkdirSync(shots, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME })
const errors = []
async function open(path, { width = 1440, height = 900, token, language = 'en', large = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, locale: 'en-IN', reducedMotion: 'reduce' })
  await context.addInitScript(([token, language, large]) => {
    if (token) sessionStorage.setItem('carequeue.patient', token)
    if (!localStorage.getItem('carequeue.language')) localStorage.setItem('carequeue.language', language)
    if (!localStorage.getItem('carequeue.prefs')) localStorage.setItem('carequeue.prefs', JSON.stringify({ large }))
  }, [token, language, large])
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(base + path)
  return page
}
const post = async (path, body, token, method = 'POST') => (await fetch(`${base}/api/${path}`, {
  method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body),
})).json()
const step = (text) => console.log('ok  ' + text)
const check = (value, text) => { if (!value) throw Error(text) }
const snap = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true })
const see = (page, text) => page.getByText(text).first().waitFor()
async function sound(page, name) {
  const bad = await page.evaluate(() => {
    const out = []
    if (document.documentElement.scrollWidth > innerWidth) out.push('sideways scroll')
    for (const el of document.querySelectorAll('a, button')) {
      const box = el.getBoundingClientRect()
      if (box.width <= 1) continue // Hidden, or the skip link, which shows when it has focus.
      if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).display !== 'inline') out.push(`${el.textContent.trim()} is cut off`)
      if (box.height < 43.5 || box.left < 0 || box.right > innerWidth + 1) out.push(`${el.textContent.trim()} ${Math.round(box.width)}x${Math.round(box.height)}`)
    }
    for (const el of document.querySelectorAll('h1, h2, h3')) {
      const box = el.getBoundingClientRect(), around = el.parentElement.getBoundingClientRect()
      if (box.width > 1 && (el.scrollWidth > el.clientWidth + 2 || box.right > around.right + 1)) out.push(`heading "${el.textContent.trim()}" does not fit`)
    }
    return out
  })
  check(!bad.length, `${name}: ${bad.join('; ')}`)
}

try {
  await post('demo', { action: 'reset' })
  const signIn = async (username) => (await post('auth/login', { username, password: 'carequeue-demo' })).token
  const [token, reception] = [await signIn('patient'), await signIn('reception')]
  const visits = await (await fetch(`${base}/api/my/visits`, { headers: { Authorization: `Bearer ${token}` } })).json()
  const visit = visits.find((v) => v.token === 15)

  const web = await open('/')
  await see(web, '4 people waiting')
  await snap(web, 'w01-home')
  await sound(web, 'home')
  await web.getByLabel('Department').selectOption({ label: 'Eye care' })
  await web.getByRole('button', { name: 'Find a time' }).click()
  await web.getByRole('article', { name: 'Dr. Meera Joseph' }).waitFor()
  check(await web.getByRole('article').count() === 1, 'the department filter is off')
  await web.getByRole('button', { name: 'All', exact: true }).click()
  const rahim = web.getByRole('article', { name: 'Dr. Rahim Khan' })
  await rahim.getByText('15 min late').waitFor()
  await snap(web, 'w01-doctors')
  await rahim.getByRole('link', { name: /^\d+:\d+ AM/ }).first().click()
  await web.getByLabel('I need to leave by').fill('13:00')
  await see(web, 'Sign in to book this time')
  await snap(web, 'w01-doctor')
  await web.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Patient guide' }).click()
  await web.getByRole('link', { name: 'See an example' }).click()
  await web.waitForFunction(() => Math.abs(document.getElementById('late').getBoundingClientRect().top) < 120)
  step('the open pages: find, filter, a doctor, the guide and the example')
  await web.getByRole('link', { name: 'Follow my turn' }).first().click()
  await web.getByRole('button', { name: 'Continue as Kavya' }).click()
  await see(web, 'Everything fits')
  await web.getByRole('link', { name: 'CareQueue' }).first().click()
  await see(web, 'Your visits')
  await snap(web, 'w02-home')
  await sound(web, 'home')
  await web.getByRole('link', { name: 'Your visit', exact: true }).click()
  await see(web, 'Everything fits')
  await snap(web, 'w03-booked')
  await sound(web, 'booked')
  step('sign in, home and a booked visit as a website')

  await web.getByRole('link', { name: 'I’ve reached the clinic' }).click()
  await web.getByRole('textbox').fill('CARE24')
  await snap(web, 'w04-check-in')
  await web.getByRole('button', { name: 'Check in' }).click()
  await see(web, '3 people before you')
  const joins = web.locator('[data-line]')
  check(await joins.count() === 4, 'the queue should show the room, 3 people and you')
  await snap(web, 'w05-my-turn')
  await sound(web, 'my turn')

  const draft = { minutes: 40, reason: 'called_away' }
  const texts = { message_en: 'Dr. Arun Kumar is running about 40 minutes late.', message_ta: 'டாக்டர் அருண் குமார் சுமார் 40 நிமிடம் தாமதமாகப் பார்ப்பார்.' }
  await post(`staff/doctors/${visit.doctor.id}/delay`, { ...draft, ...texts, approved: true }, reception)
  await see(web, 'running about 40 minutes late')
  await snap(web, 'w06-delay')
  await sound(web, 'delay')
  await see(web, 'Choose what works for you')
  check(await web.locator('[data-clash]').count() >= 2, 'the overlap is not marked on both rows')
  step('the delay and the choices share one page')
  await web.goto(`${base}/visit/${visit.id}/options`)
  await see(web, 'Choose what works for you')
  await snap(web, 'w07-options')
  await sound(web, 'options')
  await web.getByRole('button', { name: /^11:30/ }).click()
  await see(web, 'Kept until the new time is confirmed')
  await snap(web, 'w08-confirm')
  await sound(web, 'confirm')
  step('queue, delay, options and the request')

  const pages = [['/', 'home'], ['/doctors', 'doctors'], ['/guide', 'guide'], [`/visit/${visit.id}`, 'delay'], [`/visit/${visit.id}/options`, 'options'], [`/visit/${visit.id}/ask`, 'ask'],
    [`/visit/${visit.id}/time`, 'time'], ['/settings', 'settings'], [`/book/${visit.doctor.id}`, 'booking']]
  // These pages are only read, so a few sizes are checked at the same time.
  const some = async (list, work) => { const left = [...list]; await Promise.all([1, 2, 3].map(async () => { while (left.length) await work(left.shift()) })) }
  await some([[1440, 'ta', false], [1024, 'ta', true], [1024, 'en', false], [768, 'en', false], [390, 'ta', false], [390, 'en', false], [320, 'ta', true]], async ([width, language, large]) => {
    const page = await open('/', { width, language, large, token })
    for (const [path, name] of pages) {
      await page.goto(base + path)
      await page.locator('h1, h2').first().waitFor()
      await page.waitForTimeout(350)
      await sound(page, `${name} at ${width} ${language}`)
      await snap(page, `z-${width}-${language}-${name}`)
    }
    await page.context().close()
  })
  step('no sideways scroll and full-size buttons from 320 to 1440, English and Tamil')

  await some([[1440, false], [1024, true], [768, false], [390, false]], async ([width, large]) => {
    const desk = await open('/staff', { width, large })
    await desk.getByRole('button', { name: 'Continue as Reception' }).click()
    await see(desk, 'Queues now')
    for (const path of ['', `?doctor=${visit.doctor.id}`, `/delay/${visit.doctor.id}`, '/desk', '/requests', '/report']) {
      await desk.goto(`${base}/staff${path}`)
      await desk.locator('h1').first().waitFor()
      await desk.waitForTimeout(400)
      check(!(await desk.getByText('Try the demo').count()), 'staff page is signed out')
      await sound(desk, `staff${path} at ${width}`)
      await snap(desk, `y-${width}-staff${path.replace(/\W/g, '-')}`)
    }
    await desk.context().close()
  })
  step('staff pages fit from 390 to 1440')

  // Booking in one page: time, plans and a summary.
  await web.goto(`${base}/book/${visit.doctor.id + 1}`)
  await see(web, 'Choose a day and a time first.')
  await web.getByRole('button', { name: 'See more days' }).click()
  const days = await web.getByRole('group', { name: 'Day' }).getByRole('button').allTextContents()
  check(days.length === 7 && !days.some((d) => d.includes('Sun')), `the clinic is closed on Sunday: ${days}`)
  check(await web.getByRole('button', { name: 'Save and book' }).isDisabled(), 'can book without a time')
  await web.getByRole('button', { name: '3:00 PM' }).click()
  await web.getByLabel('I need to leave by').fill('16:30')
  await see(web, 'Leave by 4:30')
  await snap(web, 'w09-book')
  await web.getByRole('button', { name: 'Save and book' }).click()
  await see(web, 'You’re booked for 3:00')
  step('book a time with a leave-by time on one page')

  // Looking needs no account. Signing in at the last step keeps every choice.
  const guest = await open(`/book/${visit.doctor.id + 3}`)
  await guest.getByRole('button', { name: '3:30 PM' }).click()
  await guest.getByLabel('I need to leave by').fill('16:45')
  await guest.getByRole('button', { name: 'Continue as Kavya' }).click()
  await guest.getByRole('button', { name: 'Save and book' }).click()
  await see(guest, 'You’re booked for 3:30')
  await see(guest, 'Leave by 4:45')
  await guest.goto(`${base}/visit`)
  await guest.locator('main a[href^="/visit/"]').nth(2).waitFor() // Several visits are a list, not a redirect.
  await guest.context().close()
  step('choices survive signing in at the last step')

  // The menu on a phone
  const pocket = await open('/', { width: 390, height: 844, token })
  await pocket.getByRole('button', { name: 'Open the menu' }).click()
  await snap(pocket, 'w14-menu')
  await pocket.keyboard.press('Escape')
  check(!(await pocket.locator('#menu').count()), 'Escape does not close the menu')
  await pocket.getByRole('button', { name: 'Open the menu' }).click()
  await pocket.locator('#menu').getByRole('link', { name: 'Contact' }).click()
  await pocket.waitForFunction(() => Math.abs(document.getElementById('contact').getBoundingClientRect().top) < 120)
  check(!(await pocket.locator('#menu').count()), 'the menu stays open')
  await pocket.context().close()
  step('the phone menu opens, closes and reaches a section')

  // The language button is remembered for the account too.
  await web.getByRole('button', { name: 'தமிழ்' }).click()
  await see(web, 'முன்பதிவு ஆகிவிட்டது')
  const me = await (await fetch(`${base}/api/me`, { headers: { Authorization: `Bearer ${token}` } })).json()
  check((me.user ?? me).language === 'ta', 'the language was not saved')
  await web.getByRole('button', { name: 'English' }).click()
  await see(web, 'You’re booked for 3:00')
  step('change language from the header')

  // The queue gets shorter on both devices, then it is your turn.
  const live = await open(`/visit/${visit.id}`, { token })
  const mobile = await open(`/visit/${visit.id}`, { width: 390, height: 844, token })
  await live.getByRole('button', { name: 'Choose this' }).first().click()
  await see(live, '3 people before you')
  await live.getByRole('button', { name: 'I’m stepping out' }).click()
  await see(live, 'You told us you stepped out')
  await live.getByRole('button', { name: 'I’m back' }).click()
  await see(live, 'You can step out')
  await mobile.reload()
  await see(mobile, '3 people before you')
  await snap(mobile, 'w10-phone-visit')
  await post(`staff/doctors/${visit.doctor.id}/delay`, {}, reception, 'DELETE')
  const desk = await open('/staff')
  await desk.getByRole('button', { name: 'Continue as Reception' }).click()
  const board = desk.getByRole('region', { name: 'Dr. Arun Kumar' }) // Every doctor has the same buttons.
  await board.getByRole('button', { name: 'Visit finished' }).click()
  for (const t of [12, 13, 14]) {
    await board.getByRole('button', { name: `Call token ${t}` }).click()
    await board.getByRole('button', { name: 'They came in' }).click()
    await board.getByRole('button', { name: 'Visit finished' }).click()
  }
  await see(live, 'You’re next')
  check(await live.locator('[data-line]').count() === 1, 'one line should join the room to you')
  await snap(live, 'w11-next')
  await board.getByRole('button', { name: 'Call token 15' }).click()
  await see(live, 'Go to Room 2')
  await see(mobile, 'Go to Room 2')
  await snap(live, 'w12-your-turn')
  await snap(mobile, 'w13-phone-your-turn')
  await sound(live, 'your turn')
  step('stepping out, the queue moving up and the call, on two devices')

  // The last pages of a visit, also in Tamil with large text on a small phone.
  const small = []
  for (const [width, language, large] of [[320, 'ta', true], [390, 'ta', false], [320, 'en', true]])
    small.push([await open(`/visit/${visit.id}`, { width, height: 844, token, language, large }), `${width} ${language}`])
  const fits = async (name) => {
    for (const [page, size] of small) {
      await page.waitForTimeout(500)
      await sound(page, `${name} at ${size}`)
      await snap(page, `x-${name}-${size.replace(' ', '-')}`)
    }
  }
  await fits('called')
  await board.getByRole('button', { name: 'They came in' }).click()
  await see(live, 'You’re with Dr. Arun Kumar')
  await fits('in-room')
  await board.getByRole('button', { name: 'Visit finished' }).click()
  await see(live, 'Your visit is finished')
  await fits('finished')
  step('the called, in-room and finished pages, down to 320 wide')
  // A slow answer must not put an older queue back on the screen after someone else has moved it on.
  await post('demo', { action: 'reset' })
  const slow = await open('/staff')
  await slow.getByRole('button', { name: 'Continue as Reception' }).click()
  const column = slow.getByRole('region', { name: 'Dr. Arun Kumar' })
  const other = await signIn('reception')
  await slow.route('**/api/staff/entries/*/finish', async (route) => {
    const answer = await route.fetch()
    await post(`staff/doctors/${visit.doctor.id}/call-next`, {}, other)
    await slow.waitForTimeout(1200) // The live update arrives first.
    await route.fulfill({ response: answer })
  })
  const answered = slow.waitForResponse((r) => r.url().endsWith('/finish'))
  await column.getByRole('button', { name: 'Visit finished' }).click()
  await (await answered).finished()
  await slow.waitForTimeout(1000)
  check(await column.getByRole('button', { name: 'They came in' }).count() === 1, 'the board shows an older queue')
  step('a slow answer does not bring back an older queue')
  if (errors.length) throw Error('browser errors:\n' + errors.join('\n'))
  console.log('All desktop steps passed.')
} catch (error) {
  console.error('FAILED', error.message, errors)
  if (shots) for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${shots}/fail-${i}.png`, fullPage: true })
  process.exitCode = 1
} finally {
  await browser.close()
}
