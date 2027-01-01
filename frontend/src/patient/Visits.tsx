import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router'
import { useLoad } from '../lib/session'
import type { VisitBrief } from '../lib/types'
import { Chip, ErrorNote, Icon, LinkButton, type Tone } from '../ui'
import { Band, Screen } from './Site'
import { doctorAndRoom, when } from './words'

export function VisitRow({ visit }: { visit: VisitBrief }) {
  const { t } = useTranslation()
  const live = visit.state && visit.status === 'checked_in' ? visit.state : visit.status
  const tone: Tone = live === 'booked' || live === 'waiting' ? 'good' : live === 'called' || live === 'missed' ? 'brand' : 'info'
  return (
    <Link to={`/visit/${visit.id}`} className="flex min-h-[72px] items-center gap-4 rounded-card bg-white p-5 shadow-card hover:bg-brand-soft lg:p-6">
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <strong className="lg:text-lg">{when(visit.date, visit.slot)}</strong>
        <span className="text-sm text-muted">{doctorAndRoom(visit.doctor)}. {t('token', { token: visit.token })}</span>
        <Chip tone={tone}>{t(`status.${live}` as 'status.booked')}</Chip>
      </span>
      <span className="text-brand"><Icon name="next" /></span>
    </Link>
  )
}

export const isActive = (v: VisitBrief) => v.status === 'booked' || v.status === 'checked_in'

/** "Your visit" in the menu. With one visit to follow, it opens that visit. */
export function Visits() {
  const { t } = useTranslation()
  const { data, error } = useLoad<VisitBrief[]>('my/visits')
  const active = data?.filter(isActive) ?? []
  const past = data?.filter((v) => !isActive(v)) ?? []
  if (active.length === 1) return <Navigate to={`/visit/${active[0].id}`} replace />
  return (
    <Screen title={t('home.yourVisits')} narrow band={<Band narrow title={t('home.yourVisits')} crumbs={[[t('nav.home'), '/'], [t('home.yourVisits')]]} />}>
      <ErrorNote code={error} />
      {data && !active.length && <p>{t('ask.noVisits')}</p>}
      {active.map((v) => <VisitRow key={v.id} visit={v} />)}
      {data && !active.length && <LinkButton className="sm:self-start" to="/doctors">{t('home.book')}</LinkButton>}
      {past.length > 0 && <h2>{t('home.past')}</h2>}
      {past.slice(0, 10).map((v) => <VisitRow key={v.id} visit={v} />)}
    </Screen>
  )
}
