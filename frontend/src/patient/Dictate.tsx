import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { canDictate, useDictation } from '../lib/voice'
import { Button, Card } from '../ui'

/** Speak a question instead of typing it. The words land in the box to check, and are never sent by themselves. */
export function Dictate({ text, setText }: { text: string; setText: (text: string) => void }) {
  const { t, i18n } = useTranslation()
  const [step, setStep] = useState<'closed' | 'explain' | 'agreed'>('closed')
  const before = useRef('')
  const { listening, problem, start, stop, cancel } = useDictation(i18n.language, (heard) =>
    setText(`${before.current} ${heard}`.trim().slice(0, 300)))
  if (!canDictate()) return <p className="text-sm text-muted">{t('voice.none')}</p>
  const begin = () => {
    before.current = text
    setStep('agreed')
    start()
  }
  if (step === 'explain')
    return (
      <Card className="border-[1.5px] border-peacock">
        <h2>{t('voice.title')}</h2>
        <p>{t('voice.about')}</p>
        <Button look="secondary" onClick={begin}>{t('voice.allow')}</Button>
        <Button look="quiet" onClick={() => setStep('closed')}>{t('voice.type')}</Button>
      </Card>
    )
  return (
    <div className="flex flex-col gap-2">
      <p role="status" className="font-bold empty:hidden">
        {listening ? t('voice.listening') : problem ? t(`voice.${problem}`) : step === 'agreed' && text ? t('voice.check') : ''}
      </p>
      {listening ? (
        <div className="grid grid-cols-2 gap-3">
          <Button look="secondary" onClick={stop}>{t('voice.stop')}</Button>
          <Button look="quiet" onClick={() => { cancel(); setText(before.current) }}>{t('voice.cancel')}</Button>
        </div>
      ) : <Button look="secondary" onClick={() => (step === 'agreed' ? begin() : setStep('explain'))}>{t('voice.speak')}</Button>}
    </div>
  )
}
