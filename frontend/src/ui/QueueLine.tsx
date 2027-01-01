import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useWide } from '../lib/wide'
import { Icon } from './index'

/**
 * Where you stand: the room, the people before you, then you. It is only a picture, so the
 * page always says the number in words. When many are waiting, the nearest are drawn and
 * the rest become one "+N" circle. Nobody is named.
 */
export function QueueLine({ ahead, token, room }: { ahead: number; token: number; room: string }) {
  const { t } = useTranslation()
  const most = useWide() ? 5 : 3
  const more = Math.max(ahead - most, 0)
  const size = 'w-[clamp(26px,10vw,40px)] lg:w-[52px]'
  const dot = `flex aspect-square items-center justify-center rounded-full ${size}`
  const people = [
    ...(more ? [<span key="more" className={`${dot} bg-neutral-soft text-sm font-semibold`}>+{more}</span>] : []),
    ...Array.from({ length: Math.min(ahead, most) }, (_, i) => (
      <span key={i} className={`${dot} border-[1.5px] border-control text-muted`}><Icon name="person" size={20} /></span>
    )),
  ]
  const stop = (key: string, picture: ReactNode, name = '', strong = false) => (
    <div key={key} className="relative flex-none pb-8">
      {picture}
      {name && <span className={`absolute bottom-0 text-sm whitespace-nowrap ${strong ? 'right-1/2 translate-x-1/2 font-semibold' : key === 'room' ? 'left-0' : 'left-0 text-muted lg:left-1/2 lg:-translate-x-1/2'}`}>{name}</span>}
    </div>
  )
  const line = (key: string, last: boolean) => (
    <span key={key} data-line className={`mt-[calc(clamp(26px,10vw,40px)/2-1px)] h-[3px] min-w-1 flex-1 rounded-full lg:mt-[25px] ${last ? 'bg-brand' : 'bg-line'}`} />
  )
  return (
    <div aria-hidden="true" className="flex items-start gap-1.5 lg:gap-4 lg:px-3">
      {stop('room', <span className={`${dot} bg-brand-tint text-brand`}><Icon name="door" size={22} /></span>, room)}
      {people.map((person, i) => [line(`l${i}`, false), stop(`p${i}`, person, i === 0 && !more ? t('turn.next') : '')])}
      {line('you', true)}
      {stop('you', <span className={`${dot} bg-brand font-semibold text-white lg:!-mt-1 lg:!w-[60px] lg:text-2xl`}>{token}</span>, t('turn.you'), true)}
    </div>
  )
}
