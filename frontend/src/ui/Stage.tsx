import { useTranslation } from 'react-i18next'
import { diamond } from './kolamLines'
import { Kolam, QueueKolam } from './Kolam'
import { Kolam3D } from './Kolam3D'

/** The 3D picture beside the words. The page always says the same thing in text. */
export function QueueStage({ mode, ahead, token, sign, minutes, className = 'size-full' }: {
  mode: 'queue' | 'delay' | 'turn'; ahead: number; token: number; sign: string; minutes?: number; className?: string
}) {
  const { t } = useTranslation()
  return (
    <Kolam3D mode={mode} ahead={ahead} token={token} sign={sign} minutes={minutes} className={className}
      label={mode === 'turn' ? `${t('now.title')}. ${sign}` : t('turn.ahead', { count: ahead })}>
      <QueueKolam ahead={ahead} onGold={mode === 'delay'} />
    </Kolam3D>
  )
}

/** The clinic's courtyard. Decoration only. */
export const HomeStage = ({ sign }: { sign: string }) => (
  <Kolam3D mode="home" ahead={0} token="" sign={sign} className="size-full">
    <Kolam points={diamond(3)} gap={86} width={5} dot="var(--color-turmeric)" dotSize={8} />
  </Kolam3D>
)
