import type { AiReply } from '../lib/ai'
import { Chip } from '../ui'

const reasons: Record<string, string> = {
  ai_disabled: 'AI is off on this server.', not_configured: 'AI is not set up on this server.',
  quota: 'AI is busy or its limit is used up. Try again later.', timeout: 'AI took too long to answer.',
  model_unavailable: 'This AI model is not available to the clinic’s key.',
  invalid_reply: 'The AI reply broke the clinic’s rules, so it was not used.',
  changed: 'The numbers changed while the AI was working. Try again.',
}

/** Who wrote this, why AI was not used, and exactly what it was given. */
export function AiSource({ reply, fallback = '' }: { reply: AiReply<unknown>; fallback?: string }) {
  if (reply.source === 'local')
    return <p className="font-semibold">{reasons[reply.reason_code ?? ''] ?? 'AI is unavailable.'} {fallback}</p>
  return (
    <div className="flex flex-col gap-1 text-sm">
      <Chip tone="good">{reply.simulated ? 'Practice AI, not Gemini' : 'Written with Gemini'}</Chip>
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-brand hover:text-brand-dark">What did the AI see?</summary>
        <pre tabIndex={0} className="max-h-60 overflow-auto rounded-xl bg-neutral-soft p-3 text-[0.8125rem] whitespace-pre-wrap">{JSON.stringify(reply.sent, null, 1)}</pre>
      </details>
    </div>
  )
}
