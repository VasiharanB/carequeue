/**
 * What differs in the Android app. `npm run build:app` sets VITE_SERVER; the website leaves it empty,
 * and then none of the Android code is loaded.
 */
export const SERVER: string = import.meta.env.VITE_SERVER ?? ''
export const inApp = SERVER !== ''
/** Links that leave the app, such as the QR code at the door, need the website's address. */
export const SITE = SERVER || location.origin

/** The address Google's answer comes back to in the app. It is also in AndroidManifest.xml. */
const APP_SCHEME = 'io.github.vasiharanb.carequeue:'

let voices: string[] = []

/** Android's own voices. The phone may still be starting its speech service, so ask a few times. */
export const nativeVoicesReady: Promise<void> = (async () => {
  if (!inApp) return
  const { TextToSpeech } = await import('@capacitor-community/text-to-speech')
  for (let tries = 0; tries < 6 && !voices.length; tries++) {
    if (tries) await new Promise((next) => setTimeout(next, 700))
    voices = await TextToSpeech.getSupportedLanguages().then((r) => r.languages, () => [])
  }
})().catch(() => {})

export function nativeSpeak(text: string, language: string, onEnd?: () => void) {
  if (!voices.some((v) => v.toLowerCase().startsWith(language))) return false
  import('@capacitor-community/text-to-speech')
    .then(({ TextToSpeech }) => TextToSpeech.speak({ text, lang: language === 'ta' ? 'ta-IN' : 'en-IN' }))
    .catch(() => {})
    .then(() => onEnd?.())
  return true
}

export const nativeHush = () => {
  import('@capacitor-community/text-to-speech').then(({ TextToSpeech }) => TextToSpeech.stop()).catch(() => {})
}

const problemFor = (message: string) =>
  /permission/i.test(message) ? 'not-allowed'
    : /no match|no speech/i.test(message) ? 'no-speech'
      : /network|server/i.test(message) ? 'network' : 'failed'

/** Android's speech recogniser with the same shape as the browser's, so the pages need no changes. */
export class NativeRecognition {
  lang = 'en-IN'
  interimResults = false // Android reports errors only when it gives one final answer.
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null = null
  onerror: ((event: { error: string }) => void) | null = null
  onend: (() => void) | null = null
  private over = false

  start() {
    void this.listen()
  }
  private async listen() {
    try {
      const { SpeechRecognition } = await import('@capacitor-community/speech-recognition')
      const allowed = await SpeechRecognition.requestPermissions()
      if (this.over) return
      if (allowed.speechRecognition !== 'granted') this.onerror?.({ error: 'not-allowed' })
      else {
        const { matches } = await SpeechRecognition.start({ language: this.lang, maxResults: 1, partialResults: false, popup: false })
        if (matches?.[0]) this.onresult?.({ results: [[{ transcript: matches[0] }]] })
      }
    } catch (e) {
      this.onerror?.({ error: problemFor(e instanceof Error ? e.message : '') })
    }
    this.over = true
    this.onend?.()
  }
  stop() {
    import('@capacitor-community/speech-recognition').then(({ SpeechRecognition }) => SpeechRecognition.stop()).catch(() => {})
  }
  abort() {
    if (this.over) return
    this.over = true
    this.stop()
  }
}

/** The phone's Back button, tapped notifications, and links to the website that Android opens in the app. */
export async function startApp(go: (path: string) => void) {
  const { App } = await import('@capacitor/app')
  App.addListener('backButton', ({ canGoBack }) => (canGoBack ? history.back() : App.minimizeApp()))
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => go(notification.extra?.path ?? '/'))
  App.addListener('appUrlOpen', ({ url }) => {
    const link = new URL(url)
    if (link.protocol === APP_SCHEME) go(`/signin${link.hash}`) // Back from Google
    else if (link.origin === SERVER) go(link.pathname + link.search + link.hash)
  })
}

const CHANNEL = 'visits'
/** The device's own notifications, for news that arrives while CareQueue is open behind something else. */
export async function deviceAlerts(ask = false): Promise<'on' | 'ask' | 'off'> {
  if (inApp) {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    if (ask) await LocalNotifications.createChannel({ id: CHANNEL, name: 'Visits and delays', importance: 5, visibility: 0 })
    const { display } = await (ask ? LocalNotifications.requestPermissions() : LocalNotifications.checkPermissions())
    return display === 'granted' ? 'on' : display === 'denied' ? 'off' : 'ask'
  }
  if (!('Notification' in window)) return 'off'
  const state = ask ? await Notification.requestPermission() : Notification.permission
  return state === 'granted' ? 'on' : state === 'denied' ? 'off' : 'ask'
}

export async function showOnDevice(id: number, body: string, path: string) {
  try {
    if ((await deviceAlerts()) !== 'on') return
    if (!inApp) return void new Notification('CareQueue', { body, tag: `carequeue-${id}`, icon: '/icon.svg' })
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    await LocalNotifications.schedule({ notifications: [
      { id: id % 2_000_000_000, title: 'CareQueue', body, channelId: CHANNEL, smallIcon: 'ic_notification', iconColor: '#0A6470', extra: { path } },
    ] })
  } catch { /* Some phone browsers do not allow this. The card on the page still shows. */ }
}
