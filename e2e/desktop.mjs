// The patient website on wide screens, and the 3D pictures. Needs a running demo server.
// Run: node e2e/desktop.mjs [address] [folder for screenshots]
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const { chromium } = createRequire(new URL('../frontend/', import.meta.url))('playwright-core')

const base = process.argv[2] ?? 'http://127.0.0.1:8000'
const shots = process.argv[3]
if (shots) mkdirSync(shots, { recursive: true })
const launch = (args) => chromium.launch({ executablePath: process.env.CHROME, args })
const browser = await launch(['--enable-unsafe-swiftshader'])
const plain = await launch(['--disable-gpu', '--disable-3d-apis'])
const errors = []
async function open(path, { width = 1440, height = 900, token, language = 'en', large = false, motion = 'reduce', from = browser } = {}) {
  const context = await from.newContext({ viewport: { width, height }, locale: 'en-IN', reducedMotion: motion })
  await context.addInitScript(([token, language, large]) => {
    if (token) sessionStorage.setItem('carequeue.patient', token)
    if (!localStorage.getItem('carequeue.language')) localStorage.setItem('carequeue.language', language)
    if (!localStorage.getItem('carequeue.prefs')) localStorage.setItem('carequeue.prefs', JSON.stringify({ large }))
  }, [token, language, large])
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.scene = 0
  page.on('request', (r) => { if (/kolamScene/.test(r.url())) page.scene++ })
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
const solid = (page) => page.locator('canvas:not(.invisible)').first().waitFor()
async function sound(page, name) {
  const bad = await page.evaluate(() => {
    const out = []
    if (document.documentElement.scrollWidth > innerWidth) out.push('sideways scroll')
    for (const el of document.querySelectorAll('a, button')) {
      const box = el.getBoundingClientRect()
      if (box.width && (box.height < 43.5 || box.left < 0 || box.right > innerWidth + 1)) out.push(`${el.textContent.trim()} ${Math.round(box.width)}x${Math.round(box.height)}`)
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
  await solid(web)
  await snap(web, 'w01-sign-in')
  await sound(web, 'sign in')
  await web.getByRole('button', { name: 'Continue as Kavya' }).click()
  await see(web, 'Your visits')
  await solid(web)
  await snap(web, 'w02-home')
  await sound(web, 'home')
  await web.getByRole('link', { name: 'My turn' }).click()
  await see(web, 'Everything fits')
  await solid(web)
  await snap(web, 'w03-booked')
  await sound(web, 'booked')
  step('sign in, home and a booked visit as a website')

  await web.getByRole('link', { name: 'I’ve reached the clinic' }).click()
  await web.getByRole('textbox').fill('CARE24')
  await snap(web, 'w04-check-in')
  await web.getByRole('button', { name: 'Check in' }).click()
  await see(web, '3 people before you')
  await solid(web)
  check(await web.getByRole('img', { name: '3 people before you' }).count() === 1, 'the picture has no name')
  await snap(web, 'w05-my-turn')
  await sound(web, 'my turn')

  const draft = { minutes: 40, reason: 'called_away' }
  const texts = { message_en: 'Doctor A is running about 40 minutes late.', message_ta: 'மருத்துவர் A சுமார் 40 நிமிடம் தாமதமாகப் பார்ப்பார்.' }
  await post(`staff/doctors/${visit.doctor.id}/delay`, { ...draft, ...texts, approved: true }, reception)
  await see(web, 'running about 40 minutes late')
  await solid(web)
  await snap(web, 'w06-delay')
  await sound(web, 'delay')
  await web.getByRole('link', { name: 'See my options' }).click()
  await see(web, 'Choose what works for you')
  await solid(web)
  await snap(web, 'w07-options')
  await sound(web, 'options')
  await web.getByRole('button', { name: /^11:30/ }).click()
  await see(web, 'Kept until the new time is confirmed')
  await snap(web, 'w08-confirm')
  await sound(web, 'confirm')
  step('queue, delay, options and the request, each with its own picture')

  const pages = [['/', 'home'], [`/visit/${visit.id}`, 'delay'], [`/visit/${visit.id}/options`, 'options'], [`/visit/${visit.id}/ask`, 'ask'],
    [`/visit/${visit.id}/time`, 'time'], ['/settings', 'settings'], [`/book/${visit.doctor.id}`, 'booking']]
  for (const [width, language, large] of [[1440, 'ta', false], [1024, 'ta', true], [1024, 'en', false], [768, 'en', false], [390, 'en', false], [320, 'ta', true]]) {
    const page = await open('/', { width, language, large, token })
    for (const [path, name] of pages) {
      await page.goto(base + path)
      await page.locator('h1, h2').first().waitFor()
      await page.waitForTimeout(150)
      await sound(page, `${name} at ${width} ${language}`)
      await snap(page, `z-${width}-${language}-${name}`)
    }
    await page.context().close()
  }
  step('no sideways scroll and full-size buttons from 320 to 1440, English and Tamil')

  await web.goto(base + '/settings')
  await web.getByLabel('3D pictures').uncheck()
  const before = web.scene
  await web.goto(base + `/visit/${visit.id}`)
  await see(web, 'running about 40 minutes late')
  await web.waitForTimeout(500)
  check(web.scene === before && !(await web.locator('canvas:not(.invisible)').count()), '3D still loads when it is off')
  await snap(web, 'w09-flat')
  const old = await open(`/visit/${visit.id}`, { token, from: plain })
  await see(old, 'running about 40 minutes late')
  await old.waitForTimeout(800)
  check(!(await old.locator('canvas:not(.invisible)').count()) && await old.locator('svg .kolam-line').count() > 1, 'no drawing without WebGL')
  step('the flat drawing stays when 3D is off or not supported')

  const staff = await open('/staff')
  await see(staff, 'Continue as Reception')
  await staff.waitForTimeout(400)
  check(!staff.scene, 'staff pages load the 3D code')
  const phone = await open('/', { width: 390, height: 844, token })
  await see(phone, 'Your visits')
  await phone.waitForTimeout(400)
  check(!phone.scene, 'the phone home page loads the 3D code')
  step('3D code loads only where it is shown')

  // Moving pictures: the queue shortens, then the door opens.
  await web.goto(base + '/settings')
  await web.getByLabel('3D pictures').check()
  const live = await open(`/visit/${visit.id}`, { token, motion: 'no-preference' })
  const mobile = await open(`/visit/${visit.id}`, { width: 390, height: 844, token, motion: 'no-preference' })
  await live.getByRole('button', { name: 'Keep my place' }).click()
  await see(live, '3 people before you')
  await mobile.reload()
  await see(mobile, '3 people before you')
  await solid(mobile)
  await mobile.waitForTimeout(1500)
  await snap(mobile, 'w10-phone-turn')
  await sound(mobile, 'phone queue')
  await post(`staff/doctors/${visit.doctor.id}/delay`, {}, reception, 'DELETE')
  const desk = await open('/staff')
  await desk.getByRole('button', { name: 'Continue as Reception' }).click()
  await desk.getByRole('button', { name: 'Visit finished' }).click()
  for (const t of [12, 13, 14]) {
    await desk.getByRole('button', { name: `Call token ${t}` }).click()
    await desk.getByRole('button', { name: 'They came in' }).click()
    await desk.getByRole('button', { name: 'Visit finished' }).click()
  }
  await see(live, 'You’re next')
  await live.waitForTimeout(1500)
  await snap(live, 'w11-next')
  await desk.getByRole('button', { name: 'Call token 15' }).click()
  await see(live, 'Go to Room 2')
  await see(mobile, 'Go to Room 2')
  await solid(live)
  await live.waitForTimeout(1500)
  await snap(live, 'w12-your-turn')
  await snap(mobile, 'w13-phone-your-turn')
  await sound(live, 'your turn')
  step('the queue moves up and the door opens')
  if (errors.length) throw Error('browser errors:\n' + errors.join('\n'))
  console.log('All desktop steps passed.')
} catch (error) {
  console.error('FAILED', error.message, errors)
  if (shots) for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${shots}/fail-${i}.png`, fullPage: true })
  process.exitCode = 1
} finally {
  await browser.close()
  await plain.close()
}
