import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Icon, LinkButton, type IconName } from '../ui'
import { Band, Screen } from './Site'

const questions = ['checkIn', 'elsewhere', 'missed', 'late', 'noPhone'] as const

/** Common questions. The first is open, so it is clear that they open. */
export function Questions({ count = questions.length }: { count?: number }) {
  const { t } = useTranslation()
  return (
    <div className="border-t border-line">
      {questions.slice(0, count).map((key, i) => (
        <details key={key} open={i === 0} className="group border-b border-line">
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-5 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
            {t(`faq.${key}`)}<span className="text-brand group-open:rotate-180"><Icon name="down" size={22} /></span></summary>
          <p className="pb-5 text-muted lg:pr-12">{t(`faq.${key}A`)}</p>
        </details>
      ))}
    </div>
  )
}

const parts = [
  ['before', [['booked', 'book'], ['clock', 'day'], ['folder', 'papers']]],
  ['clinic', [['scan', 'checkIn'], ['person', 'turn'], ['door', 'room']]],
] as const satisfies [string, [IconName, string][]][]

export function Guide() {
  const { t } = useTranslation()
  const { hash } = useLocation()
  const here = hash.slice(1) || 'before'
  return (
    <Screen title={t('nav.guide')} band={<Band title={t('nav.guide')} crumbs={[[t('nav.home'), '/'], [t('nav.guide')]]}><p>{t('guide.intro')}</p></Band>}>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-12 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-[72px] lg:pt-2">
        <nav aria-label={t('guide.onPage')} className="sticky top-8 hidden lg:block">
          {(['before', 'clinic', 'late', 'questions'] as const).map((key) => (
            <Link key={key} to={`#${key}`} aria-current={key === here ? 'location' : undefined}
              className={`flex min-h-12 items-center border-l-[3px] px-4 ${key === here ? 'border-brand font-semibold text-brand' : 'border-line font-medium hover:text-brand'}`}>{t(`guide.${key}`)}</Link>
          ))}
        </nav>
        <div className="flex flex-col gap-12">
          {parts.map(([key, steps]) => (
            <section key={key} id={key} className="flex scroll-mt-6 flex-col gap-8">
              <h2 className="section">{t(`guide.${key}`)}</h2>
              {steps.map(([icon, step]) => (
                <div key={step} className="flex gap-5 lg:gap-6">
                  <span className="flex size-15 flex-none items-center justify-center rounded-[14px] bg-brand-tint text-brand"><Icon name={icon} size={30} /></span>
                  <div><h3 className="name">{t(`guide.${step}`)}</h3><p className="max-w-[620px] pt-1.5 text-muted">{t(`guide.${step}D`)}</p></div>
                </div>
              ))}
            </section>
          ))}
          <section id="late" className="flex scroll-mt-6 flex-col gap-3 rounded-card bg-warn-soft p-6 lg:p-8">
            <h2 className="lg:!text-[1.5625rem]">{t('guide.late')}</h2>
            <p className="max-w-[620px]">{t('guide.lateD')}</p>
            <LinkButton look="secondary" to="/#late" className="mt-2 sm:self-start">{t('guide.example')}</LinkButton>
          </section>
          <section id="questions" className="flex scroll-mt-6 flex-col gap-5"><h2 className="section">{t('guide.questions')}</h2><Questions /></section>
        </div>
      </div>
    </Screen>
  )
}
