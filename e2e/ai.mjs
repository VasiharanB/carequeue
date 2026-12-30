// The AI help in a real browser. Needs a running demo server.
// Run: node e2e/ai.mjs [address] [folder for screenshots]
// EXPECT=ai (default) wants AI answers. EXPECT=local wants every screen to work without AI.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
const { chromium } = createRequire(new URL('../frontend/', import.meta.url))('playwright-core')

const base = process.argv[2] ?? 'http://127.0.0.1:8000'
const shots = process.argv[3]
const withAi = (process.env.EXPECT ?? 'ai') === 'ai'
if (shots) mkdirSync(shots, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME, args: ['--use-fake-ui-for-media-stream'],
})
const errors = []
const aiCalls = []
const isAi = (url) => /\/(explain|assistant|draft|ai\/\w+)$/.test(url)
async function open(path, { width = 390, height = 844, session = {}, large = false, language = 'en' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, locale: 'en-IN', reducedMotion: 'reduce' })
  await context.addInitScript(([session, large, language]) => {
    for (const [key, value] of Object.entries(session)) sessionStorage.setItem(`carequeue.${key}`, value)
    if (!localStorage.getItem('carequeue.language')) localStorage.setItem('carequeue.language', language)
    localStorage.setItem('carequeue.prefs', JSON.stringify({ large }))
  }, [session, large, language])
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('request', (r) => r.method() === 'POST' && isAi(r.url()) && aiCalls.push(r.url()))
  await page.goto(base + path)
  return page
}
const post = async (path, body, token) => (await fetch(`${base}/api/${path}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body),
})).json()
const step = (text) => console.log('ok  ' + text)
const check = (value, text) => { if (!value) throw Error(text) }
const snap = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true })
const see = (page, text) => page.getByText(text).first().waitFor()
const press = (page, name, exact = false) => page.getByRole('button', { name, exact }).first().click()
const fits = async (page, name) => check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `sideways scroll: ${name}`)

try {
  await post('demo', { action: 'reset' })
  const signIn = async (username) => (await post('auth/login', { username, password: 'carequeue-demo' })).token
  const [me, reception] = [await signIn('patient'), await signIn('reception')]
  const visits = await (await fetch(`${base}/api/my/visits`, { headers: { Authorization: `Bearer ${me}` } })).json()
  const visit = visits.find((v) => v.token === 15)
  await post(`my/visits/${visit.id}/check-in`, { code: 'CARE24' }, me)

  // The delay notice
  const desk = await open(`/staff/delay/${visit.doctor.id}`, { width: 1280, height: 900, session: { staff: reception } })
  const english = desk.getByLabel('English')
  const standard = await english.inputValue()
  const approve = desk.getByRole('button', { name: /Approve and send/ })
  await desk.getByRole('checkbox').check()
  await press(desk, 'Draft with Gemini')
  if (withAi) {
    await see(desk, 'Draft to compare')
    check(await approve.isDisabled(), 'approval survived a new draft')
    check((await english.inputValue()) === standard, 'the draft replaced the message by itself')
    await snap(desk, 'a01-draft')
    await press(desk, 'Use this draft')
    check((await english.inputValue()).includes('about 40 minutes late'), 'duration missing')
    await desk.getByRole('checkbox').check()
    await english.fill((await english.inputValue()) + ' Thank you.')
    check(await approve.isDisabled(), 'approval survived an edit')
    await press(desk, 'Use standard wording')
    check((await english.inputValue()) === standard, 'standard wording did not come back')
    step('draft, compare, use, edit and restore, with approval cleared each time')

    // A slow reply to an old question is dropped.
    await desk.route('**/draft', async (route) => { await new Promise((r) => setTimeout(r, 700)); await route.continue() })
    await press(desk, 'Draft with Gemini')
    await desk.getByLabel('How late?').selectOption('60')
    await see(desk, 'the draft was dropped')
    check(!(await desk.getByText('Draft to compare').count()), 'a late draft appeared')
    await desk.unroute('**/draft')
    await desk.getByLabel('How late?').selectOption('40')
    await press(desk, 'Draft with Gemini')
    await see(desk, 'Draft to compare')
    await press(desk, 'Use this draft')
    step('a late draft is dropped after a change')
  } else {
    await see(desk, 'Your message is unchanged.')
    check((await english.inputValue()) === standard, 'message changed')
    await snap(desk, 'a01-draft')
    step('no AI: the standard wording stays and can be sent')
  }
  await desk.getByRole('checkbox').check()
  await approve.click()
  await see(desk, 'About 40 minutes late')

  // Explaining the options
  const phone = await open(`/visit/${visit.id}`, { session: { patient: me } })
  await see(phone, 'may overlap your')
  await snap(phone, 'a02-delay')
  await phone.getByRole('link', { name: 'Explain my options' }).click()
  await see(phone, 'Not sure how these compare?')
  await phone.waitForTimeout(400)
  check(!aiCalls.some((u) => u.endsWith('explain')), 'asked the AI without a tap')
  await press(phone, 'Leave by')
  await press(phone, 'Explain my options')
  await see(phone, 'Free today with no clash we can see: 11:20')
  await see(phone, withAi ? 'What did the AI see?' : 'Clinic information')
  if (withAi) await see(phone, 'It looks clear of 12:00')
  await snap(phone, 'a03-explained')
  step('options explained from live facts')
  const before = aiCalls.length
  await post('demo', { action: 'forward' }) // Everyone is told that something changed.
  await see(phone, 'Your visit has changed. Ask again')
  await phone.waitForTimeout(1500)
  check(aiCalls.length === before, 'a live update called the AI')
  step('a live change clears the old explanation and does not call the AI')

  // Questions
  const tamil = await open(`/visit/${visit.id}`, { session: { patient: me }, language: 'ta' })
  await tamil.getByRole('link', { name: 'CareQueue-இடம் கேளுங்கள்' }).click()
  await tamil.getByRole('button', { name: 'எனக்கு முன் எத்தனை பேர்' }).click()
  await see(tamil, 'பேர் இருக்கிறார்கள்.')
  await tamil.getByRole('textbox').fill('இந்தத் தாமதம் என் திட்டங்களைப் பாதிக்குமா?')
  await tamil.keyboard.press('Tab') // Speak
  await tamil.keyboard.press('Tab') // Send
  await tamil.keyboard.press('Enter')
  await tamil.getByRole('link', { name: 'என் விருப்பங்களைப் பார்' }).waitFor()
  await snap(tamil, 'a04-ask-tamil')
  step('Tamil questions, one of them sent with the keyboard')
  await phone.getByRole('link', { name: 'Ask CareQueue' }).click()
  for (const [question, answer] of [['yes', 'I can’t book, change or send'], ['My chest hurts', 'speak with clinic staff'],
    ['Who is before me?', 'anything about other patients']]) {
    await phone.getByRole('textbox').fill(question)
    await press(phone, 'Send', true)
    await see(phone, answer)
  }
  await snap(phone, 'a05-ask-limits')
  await phone.getByRole('link', { name: 'Back' }).click()
  await see(phone, 'Choose what works for you')
  await phone.getByRole('link', { name: 'Ask CareQueue' }).click()
  check(!(await phone.getByText('My chest hurts').count()), 'the conversation was kept')
  await phone.goto(`${base}/ask`)
  await press(phone, 'How many people are ahead?')
  await see(phone, 'Which visit do you mean?')
  await phone.getByRole('listitem').getByRole('button').first().click()
  await press(phone, 'Send', true)
  await see(phone, /people are before you|person is before you/)
  step('limits hold, nothing is kept, and the patient picks the visit')
  const now = await (await fetch(`${base}/api/my/visits/${visit.id}`, { headers: { Authorization: `Bearer ${me}` } })).json()
  check(now.slot === '10:00' && !now.move && !now.entry.stepped_out && now.status === 'checked_in', 'AI help changed the visit')
  step('the visit is unchanged')

  const small = await open(`/visit/${visit.id}/options`, { width: 320, session: { patient: me }, large: true, language: 'ta' })
  await press(small, 'எனது விருப்பங்களை விளக்கவும்')
  await see(small, 'டோக்கன் 15')
  await fits(small, 'options at 320 in large Tamil')
  const pill = await small.getByRole('link', { name: 'CareQueue-இடம் கேளுங்கள்' }).boundingBox()
  check(pill.x + pill.width <= 320, 'the Ask button is cut off')
  await snap(small, 'a06-small-tamil')
  await small.goto(`${base}/visit/${visit.id}/ask`)
  await press(small, 'என் முறையைத் தவறவிட்டால்')
  await see(small, 'அப்போதும்')
  await fits(small, 'ask at 320 in large Tamil')
  await snap(small, 'a07-small-ask')
  for (const page of [phone, desk, tamil]) await fits(page, page.url())
  step('fits 320 and 390 pixel phones, large text and Tamil')

  // Speech. The browser's own engine is replaced, so this checks our screens, not recognition quality.
  const fakeSpeech = `
    window.spoken = []
    class Fake {
      start() { window.rec = this; window.lang = this.lang }
      stop() { this.onend?.() }
      abort() { window.aborted = true }
      say(text) { this.onresult({ results: [[{ transcript: text }]] }) }
      fail(error) { this.onerror({ error }); this.onend?.() }
    }
    window.SpeechRecognition = window.webkitSpeechRecognition = Fake
    speechSynthesis.getVoices = () => window.voices ?? [{ lang: 'en-IN', name: 'x' }]
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } }
    speechSynthesis.speak = (u) => window.spoken.push(u)
    speechSynthesis.cancel = () => window.spoken.push('cancel')`
  for (const [name, frame, language] of [['patient page', false, 'en'], ['patient page in Tamil', false, 'ta'], ['demo frame', true, 'en']]) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })
    await context.addInitScript(fakeSpeech)
    await context.addInitScript(([me, language]) => {
      sessionStorage.setItem('carequeue.patient', me); localStorage.setItem('carequeue.language', language)
    }, [me, language])
    const page = await context.newPage()
    page.setDefaultTimeout(6000)
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('request', (r) => r.method() === 'POST' && isAi(r.url()) && aiCalls.push(r.url()))
    await page.goto(base + (frame ? '/demo' : '/ask'))
    const view = frame ? await (await page.waitForSelector('iframe[title="Patient phone"]')).contentFrame() : page.mainFrame()
    const words = language === 'ta'
      ? { ask: 'CareQueue-இடம் கேளுங்கள்', speak: 'கேள்வியைப் பேசுங்கள்', allow: 'மைக்ரோஃபோனைப்', cancel: 'ரத்து', stop: 'நிறுத்து', read: 'சத்தமாகப் படி', send: 'அனுப்பு' }
      : { ask: 'Ask CareQueue', speak: 'Speak your question', allow: 'Use the microphone', cancel: 'Cancel', stop: 'Stop', read: 'Read aloud', send: 'Send' }
    const button = (text, exact) => view.getByRole('button', { name: text, exact }).first()
    const box = view.getByRole('textbox').first()
    if (frame) await view.getByRole('link', { name: words.ask }).click()
    const calls = aiCalls.length
    await button(words.speak).click()
    check(!(await view.evaluate(() => window.rec)), 'listened before explaining')
    await button(words.allow).click()
    check((await view.evaluate(() => window.lang)) === (language === 'ta' ? 'ta-IN' : 'en-IN'), 'wrong speech language')
    await view.evaluate(() => window.rec.say('something else'))
    await button(words.cancel, true).click()
    check((await box.inputValue()) === '', 'cancel kept the words')
    for (const problem of ['not-allowed', 'no-speech', 'network', 'language-not-supported']) {
      await button(words.speak).click()
      await view.evaluate((p) => window.rec.fail(p), problem)
      await button(words.speak).waitFor()
      check((await view.getByRole('status').first().textContent()).length > 10, `no message for ${problem}`)
    }
    await button(words.speak).click()
    await view.evaluate(() => window.rec.say('yes'))
    await button(words.stop, true).click()
    check((await box.inputValue()) === 'yes' && aiCalls.length === calls, 'speech was sent by itself')
    await box.fill(language === 'ta' ? 'எனக்கு முன் எத்தனை பேர் இருக்கிறார்கள்?' : 'How do I check in?')
    await button(words.send, true).click()
    await button(words.read).click()
    if (language === 'ta') await view.getByText('குரல் இல்லை').waitFor() // Only an English voice is installed.
    else {
      await view.getByRole('button', { name: 'Stop reading' }).click()
      const said = await view.evaluate(() => window.spoken.map((s) => s.text ?? s))
      check(said.some((s) => s.includes('scan the code')) && said.at(-1) === 'cancel', 'reading aloud did not start and stop')
    }
    if (!frame) await snap(page, `a08-voice-${language}`)
    step(`voice works on the ${name}, and never sends by itself`)
  }
  const plain = await open('/ask', { session: { patient: me } })
  await plain.addInitScript('delete window.SpeechRecognition; delete window.webkitSpeechRecognition')
  await plain.reload()
  await see(plain, 'You can type your question.')
  step('a browser without speech gets the typing path')

  // Admin
  const admin = await open('/staff/report', { width: 1280, height: 900, session: { staff: await signIn('admin') } })
  await press(admin, 'Explain', true)
  await see(admin, 'Doctor A has the longest announced delay, about 40 minutes.')
  await see(admin, withAi ? 'What did the AI see?' : 'AI is off on this server.')
  await press(admin, 'Find themes')
  await see(admin, 'Made-up sample, not clinic feedback')
  if (withAi) {
    await see(admin, /\d of 9, \d+%/)
    await snap(admin, 'a09-admin')
    await admin.getByText('Read and correct the comments').click()
  } else await see(admin, 'you can sort comments by hand below')
  await admin.getByLabel('Theme for comment 1', { exact: true }).selectOption('accessibility')
  await see(admin, 'Recounted with 1 of your corrections')
  await admin.getByLabel('Feedback from').selectOption('today')
  await press(admin, 'Show comments')
  await see(admin, 'There are no comments to sort for this period.')
  await fits(admin, 'admin')
  await desk.goto(`${base}/staff/report`)
  await see(desk, 'waiting now')
  check(!(await desk.getByText('Explain today').count()), 'reception can see admin tools')
  step('admin insights and themes, hidden from reception')

  if (errors.length) throw Error('browser errors:\n' + errors.join('\n'))
  console.log('All AI steps passed.')
} catch (error) {
  console.error('FAILED', error.message, errors)
  for (const [i, c] of browser.contexts().entries()) shots && (await c.pages()[0]?.screenshot({ path: `${shots}/fail-${i}.png`, fullPage: true }))
  process.exitCode = 1
} finally {
  await browser.close()
}
