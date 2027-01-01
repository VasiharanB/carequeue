import { useTranslation } from 'react-i18next'
import { Band, Screen } from './Site'

const parts = ['who', 'signIn', 'visit', 'where', 'ai', 'voice', 'remove'] as const

/** What is kept and where it goes. Google's sign-in screen links here, so keep it true when the app changes. */
export function Privacy() {
  const { t } = useTranslation()
  return (
    <Screen title={t('privacy.title')} narrow band={<Band narrow title={t('privacy.title')} crumbs={[[t('nav.home'), '/'], [t('privacy.title')]]}><p>{t('privacy.intro')}</p></Band>}>
      <div className="flex flex-col gap-9">
        {parts.map((key) => (
          <section key={key} className="flex flex-col gap-2"><h2>{t(`privacy.${key}`)}</h2><p className="text-muted">{t(`privacy.${key}D`)}</p></section>
        ))}
        <a href="https://github.com/VasiharanB/carequeue/issues" target="_blank" rel="noreferrer" className="btn inline-flex min-h-[54px] items-center justify-center self-start rounded-control px-6 font-semibold border-[1.5px] border-control bg-white text-ink hover:bg-neutral-soft">{t('privacy.github')}</a>
      </div>
    </Screen>
  )
}
