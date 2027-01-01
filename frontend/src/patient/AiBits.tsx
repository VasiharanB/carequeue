import { useTranslation } from 'react-i18next'
import type { AiReply, Point } from '../lib/ai'
import i18n from '../lib/i18n'
import { clockRange, clockTime } from '../lib/time'
import { useReadAloud } from '../lib/voice'
import { Button, Chip } from '../ui'
import { clashText, labelled, when } from './words'
import type { Clash } from '../lib/types'

const quiet = new Set(['kept_local', 'nothing_to_compare', 'medical', 'privacy', 'no_action'])

/** Says plainly who wrote this, and lets people see what the AI was given. */
export function Source({ reply }: { reply: AiReply<unknown> }) {
  const { t } = useTranslation()
  const ai = reply.source !== 'local'
  const why = !ai && reply.reason_code && !quiet.has(reply.reason_code)
  return (
    <div className="flex flex-col gap-2 text-sm">
      <Chip tone={ai ? 'good' : 'info'}>{ai ? t(reply.simulated ? 'ai.practice' : 'ai.byAi') : t('ai.byClinic')}</Chip>
      {why && <p className="text-muted">{t(`ai.reason.${reply.reason_code}` as 'ai.reason.error', { defaultValue: t('ai.reason.error') })}</p>}
      {ai && reply.sent !== null && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-brand hover:text-brand-dark">{t('ai.seen')}</summary>
          <p className="pb-2 text-muted">{t('ai.seenText')}</p>
          <pre lang="en" tabIndex={0} className="max-h-60 overflow-auto rounded-xl bg-neutral-soft p-3 text-[0.8125rem] whitespace-pre-wrap">{JSON.stringify(reply.sent, null, 1)}</pre>
        </details>
      )}
    </div>
  )
}

/** Reads only when asked, because a waiting room is shared. */
export function ReadAloud({ text }: { text: string }) {
  const { t, i18n } = useTranslation()
  const { state, read, stop } = useReadAloud(i18n.language)
  return (
    <div className="flex flex-col gap-1">
      <Button look="quiet" size="desk" className="self-start !px-0" onClick={() => (state === 'reading' ? stop() : read(text))}>
        {state === 'reading' ? t('voice.stopReading') : t('voice.read')}</Button>
      {state === 'noVoice' && <p role="status" className="text-sm font-semibold">{t('settings.noVoice')}</p>}
    </div>
  )
}

/** Turns a checked fact into words. The numbers come from the clinic, not from the AI. */
export function pointText(group: 'explain' | 'answers', { key, params }: Point) {
  const p = params as Record<string, never>
  if (key.startsWith('clash')) return clashText(params as unknown as Clash)
  if (key === 'focus_clear') return i18n.t(`explain.clear_${p.kind as 'leave_by'}`, { time: p.time && clockTime(p.time) })
  return i18n.t(`${group}.${key}` as 'explain.fits', {
    ...params,
    time: p.time && clockTime(p.time),
    range: p.low && clockRange(p.low, p.high),
    name: labelled(params),
    slots: Array.isArray(params.slots) ? (params.slots as string[]).map((s) => clockTime(s)).join(', ') : undefined,
    when: p.date && when(p.date, p.slot),
  })
}
