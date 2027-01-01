import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import i18n, { setLanguage } from '../lib/i18n'
import { useAlerts } from '../lib/alerts'
import { useSession } from '../lib/session'
import { Icon, LinkButton, Logo, Note, type IconName } from '../ui'
import { Portrait } from '../ui/Portrait'

export const wrap = 'mx-auto w-[min(1240px,100%-40px)]'
const wrapNarrow = 'mx-auto w-[min(760px,100%-40px)]'

function LanguageSwitch({ className }: { className: string }) {
  const { user, api, setUser } = useSession()
  const next = i18n.language === 'ta' ? 'en' : 'ta'
  const change = () => {
    setLanguage(next)
    if (user) api<never>('PATCH', 'me', { language: next }).then(setUser).catch(() => {})
  }
  return (
    <button type="button" lang={next} onClick={change} className={`min-h-11 items-center gap-2 ${className}`}>
      <Icon name="languages" size={18} />{next === 'ta' ? 'தமிழ்' : 'English'}
    </button>
  )
}

function useLinks() {
  const { t } = useTranslation()
  const { user } = useSession()
  const { pathname, search } = useLocation()
  const asking = pathname.endsWith('/ask')
  const ask = `${pathname.match(/^\/visit\/\d+/)?.[0] ?? ''}/ask`
  return {
    main: [
      ['/#departments', t('nav.departments'), false],
      ['/doctors', t('nav.doctors'), pathname === '/doctors' || pathname.startsWith('/book/')],
      ['/visit', t('nav.visit'), !asking && (pathname.startsWith('/visit') || pathname === '/checkin')],
      ['/guide', t('nav.guide'), pathname === '/guide'],
      ['/#contact', t('nav.contact'), false],
    ] as [string, string, boolean][],
    mine: (user ? [
      [ask, t('nav.ask'), asking, 'ask'], ['/settings', t('nav.settings'), pathname === '/settings', 'settings'],
    ] : []) as [string, string, boolean, IconName][],
    from: asking ? undefined : { from: pathname + search },
  }
}

const Brand = ({ light }: { light?: boolean }) => {
  const { t } = useTranslation()
  return (
    <Link to="/" className="mr-auto flex min-h-12 min-w-0 items-center gap-2.5 lg:gap-3">
      <Logo size={42} />
      <span className="min-w-0"><strong className="block text-[1.3125rem] leading-[1.1] font-bold lg:text-[1.4375rem]">CareQueue</strong>
        <span className={`block text-sm leading-tight ${light ? 'text-[#a9c8cd]' : 'text-muted'}`}>{t('site.at')}</span></span>
    </Link>
  )
}

/** Signed out: a clear way in. Signed in: what is new. */
function Account() {
  const { t } = useTranslation()
  const { user } = useSession()
  const { unread } = useAlerts()
  const { pathname, search } = useLocation()
  if (!user)
    return pathname === '/signin' ? null
      : <LinkButton look="secondary" size="desk" className="flex-none whitespace-nowrap !px-3 sm:!px-4 max-sm:text-[0.9375rem]" to="/signin" state={{ to: pathname + search }}>{t('signIn.submit')}</LinkButton>
  return (
    <Link to="/alerts" aria-label={unread ? t('alerts.new', { count: unread }) : t('alerts.title')} className="relative flex size-12 flex-none items-center justify-center rounded-control hover:bg-neutral-soft">
      <Icon name="bell" size={25} />
      {unread > 0 && <span aria-hidden="true" className="absolute top-1 right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
    </Link>
  )
}

function Header() {
  const { t } = useTranslation()
  const { main, mine, from } = useLinks()
  const { key } = useLocation()
  // The menu belongs to the page it was opened on, so going anywhere closes it.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === key
  return (
    <header className="relative z-20" onKeyDown={(e) => e.key === 'Escape' && setOpenOn(null)}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:bg-white focus:p-4 focus:font-semibold">{t('site.skip')}</a>
      <div className="on-dark bg-deep text-sm text-[#dcecee]">
        <div className={`flex min-h-11 flex-wrap items-center gap-x-7 ${wrap}`}>
          <span className="mr-auto flex items-center gap-2 py-1.5"><Icon name="clock" size={17} />{t('site.hours')}</span>
          <span className="pb-1.5 lg:py-1.5">{t('site.project')}</span>
          <span className="hidden items-center gap-2 lg:flex"><Icon name="siren" size={17} />{t('site.emergency')}</span>
          {mine.map(([to, name, here, icon]) => (
            <Link key={to} to={to} state={icon === 'ask' ? from : undefined} aria-current={here ? 'page' : undefined}
              className={`hidden min-h-11 items-center gap-2 hover:text-white lg:flex ${here ? 'font-semibold text-white' : ''}`}><Icon name={icon} size={17} />{name}</Link>
          ))}
          <LanguageSwitch className="flex font-semibold hover:text-white max-lg:ml-auto" />
        </div>
      </div>
      <div className="border-b border-line bg-white">
        <div className={`flex min-h-[72px] items-center gap-1 lg:min-h-[88px] lg:flex-wrap lg:justify-end lg:gap-x-6 xl:gap-x-8 ${wrap}`}>
          <Brand />
          <nav aria-label={t('nav.label')} className="hidden min-w-0 self-stretch lg:flex lg:flex-wrap lg:gap-x-6 xl:gap-x-8">
            {main.map(([to, name, here]) => (
              <Link key={to} to={to} aria-current={here ? 'page' : undefined}
                className={`flex min-h-12 items-center border-y-[3px] border-transparent ${here ? 'border-b-brand font-semibold text-brand' : 'font-medium hover:text-brand'}`}>{name}</Link>
            ))}
          </nav>
          <Account />
          <div className="hidden lg:block"><LinkButton size="desk" to="/doctors">{t('nav.book')}</LinkButton></div>
          <button type="button" aria-expanded={open} aria-controls="menu" aria-label={t(open ? 'nav.close' : 'nav.menu')}
            onClick={() => setOpenOn(open ? null : key)} className="-mr-2 flex size-12 flex-none items-center justify-center rounded-control lg:hidden"><Icon name={open ? 'close' : 'menu'} size={26} /></button>
        </div>
      </div>
      {open && (
        <nav id="menu" aria-label={t('nav.label')} className="absolute inset-x-0 border-b border-line bg-white shadow-lift lg:hidden">
          <div className={`flex flex-col py-3 ${wrap}`}>
            {[...main, ...mine].map(([to, name, here]) => (
              <Link key={to} to={to} state={to.endsWith('/ask') ? from : undefined} onClick={() => setOpenOn(null)} aria-current={here ? 'page' : undefined}
                className={`flex min-h-12 items-center border-b border-line font-semibold ${here ? 'text-brand' : ''}`}>{name}</Link>
            ))}
            <p className="flex items-center gap-2 py-4 font-semibold"><Icon name="siren" size={20} />{t('site.emergency')}</p>
            <LinkButton to="/doctors">{t('home.book')}</LinkButton>
          </div>
        </nav>
      )}
    </header>
  )
}

function Footer() {
  const { t } = useTranslation()
  const lists: [string, [string, string][]][] = [
    [t('nav.visit'), [['/doctors', t('home.book')], ['/visit', t('home.follow')], ['/checkin', t('checkin.submit')], ['/visit', t('booked.move')]]],
    [t('site.clinic'), [['/#departments', t('nav.departments')], ['/doctors', t('nav.doctors')], ['/guide', t('nav.guide')], ['/staff', t('site.staff')]]],
  ]
  return (
    <footer className="on-dark mt-16 bg-deep text-[#c5dadd] lg:mt-24">
      <div className={`grid gap-9 pt-12 sm:grid-cols-2 lg:grid-cols-[1.7fr_1fr_1fr_1.2fr] lg:gap-12 lg:pt-16 ${wrap}`}>
        <div className="flex flex-col gap-5 text-white"><Brand light /><p className="max-w-[340px] text-[#c5dadd]">{t('signIn.intro')}</p></div>
        {lists.map(([name, links]) => (
          <div key={name}>
            <h2 className="pb-2 !text-base text-white">{name}</h2>
            <ul>{links.map(([to, text]) => (
              <li key={text}><Link to={to} className="inline-flex min-h-11 items-center hover:text-white">{text}</Link></li>))}</ul>
          </div>
        ))}
        <div>
          <h2 className="pb-2 !text-base text-white">{t('site.help')}</h2>
          <ul className="flex flex-col gap-2.5 pt-1.5"><li>{t('site.desk')}</li><li>{t('site.deskHours')}</li><li><strong className="text-white">{t('site.emergency')}</strong></li></ul>
        </div>
      </div>
      <div className={`mt-11 flex flex-col gap-3 border-t border-[#24525b] pt-6 pb-9 text-sm sm:flex-row sm:justify-between ${wrap}`}>
        <span>{t('site.madeUp')}</span><span>{t('site.estimates')} <Link to="/privacy" className="ml-3 inline-flex min-h-11 items-center font-semibold text-white sm:min-h-0">{t('privacy.title')}</Link></span>
      </div>
    </footer>
  )
}

const tones = {
  dark: 'on-dark bg-brand-dark text-white', soft: 'border-b border-line bg-brand-soft', warn: 'bg-warn-soft', good: 'bg-good-soft',
}
export type Crumb = [name: string, to?: string]

export const Crumbs = ({ path, dark }: { path: Crumb[]; dark?: boolean }) => {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('site.trail')} className={`flex flex-wrap items-center gap-x-2.5 text-sm ${dark ? 'text-[#a9c8cd]' : 'text-muted'}`}>
      {path.map(([name, to], i) => (
        <Fragment key={name}>{i > 0 && <span aria-hidden="true">/</span>}
          {to ? <Link to={to} className={`inline-flex min-h-11 items-center font-semibold ${dark ? 'text-white hover:text-brand-tint' : 'text-brand hover:text-brand-dark'}`}>{name}</Link>
            : <span aria-current="page">{name}</span>}</Fragment>
      ))}
    </nav>
  )
}

/** The top of every inner page, edge to edge: where you are, the main heading, and the line under it. */
export function Band({ tone = 'soft', title, children, chips, icon, portrait, crumbs, live, narrow, display }: {
  tone?: keyof typeof tones; title: ReactNode; children?: ReactNode; chips?: ReactNode; icon?: IconName
  portrait?: string; crumbs?: Crumb[]; live?: 'polite' | 'alert'; narrow?: boolean; display?: boolean
}) {
  return (
    <div role={live === 'alert' ? 'alert' : undefined} className={`overflow-hidden ${tones[tone]}`}>
      <div className={`flex gap-10 ${narrow ? wrapNarrow : wrap}`}>
        <div className={`flex min-w-0 flex-1 flex-col pt-5 pb-8 in-[.lift]:pb-[4.5rem] lg:pb-10 lg:in-[.lift]:pb-24 ${display ? 'lg:pt-14' : 'lg:pt-8'}`}>
          {crumbs && <Crumbs path={crumbs} dark={tone === 'dark'} />}
          <div className="flex gap-4 pt-1.5 lg:gap-6">
            {icon && <span className={`pt-1 [&>svg]:size-8 lg:[&>svg]:size-10 ${tone === 'warn' ? 'text-warn' : tone === 'good' ? 'text-good' : ''}`}><Icon name={icon} /></span>}
            <div className="flex min-w-0 flex-col gap-2.5">
              {chips && <div className="flex flex-wrap gap-2 pb-1">{chips}</div>}
              <h1 aria-live={live === 'polite' ? 'polite' : undefined} className={display ? 'display' : ''}>{title}</h1>
              {children && <div className={`flex max-w-[44em] flex-col gap-1 lg:text-lg ${tone === 'dark' ? 'text-[#d4e7e9]' : tone === 'soft' ? 'text-muted' : ''}`}>{children}</div>}
            </div>
          </div>
        </div>
        {portrait && <div className="relative hidden w-[340px] flex-none lg:block"><Portrait who={portrait} className="absolute top-6 left-9 w-[270px]" /></div>}
      </div>
    </div>
  )
}

/**
 * One page of the website: header, a `band` across the top, the content, and the footer.
 * `aside` is a second column from 1024 px. `lift` lets the first cards overlap the band.
 * `ready` turns true once the sections of a long page are in place, so a link to one of them lands right.
 */
export function Screen({ title, band, children, footer, aside, narrow, lift, full, ready = true }: {
  title: string; band?: ReactNode; children?: ReactNode; footer?: ReactNode; aside?: ReactNode
  narrow?: boolean; lift?: boolean; full?: boolean; ready?: boolean
}) {
  const { t } = useTranslation()
  const { online, user } = useSession()
  const { pathname, hash, key } = useLocation()
  useEffect(() => { document.title = title === 'CareQueue' ? t('site.title') : `${title} | CareQueue` }, [title, t])
  useEffect(() => { if (!hash) scrollTo({ top: 0, behavior: 'instant' }) }, [pathname, hash])
  useEffect(() => {
    if (hash && ready) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash, key, ready])
  const actions = footer && <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:[&>[role=alert]]:w-full">{footer}</div>
  const lost = user && !online && <Note tone="warn" icon="alert" title={t('reconnecting')} live />
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main id="main" tabIndex={-1} className="flex-1 !outline-none">
        {band && <div className={lift ? 'lift' : ''}>{band}</div>}
        {full ? <>{lost && <div className={`py-4 ${wrap}`}>{lost}</div>}{children}</> : (
          <div className={`flex flex-col gap-6 ${lift ? 'relative z-[1] -mt-12' : 'pt-8 lg:pt-10'} ${narrow ? wrapNarrow : wrap}`}>
            {lost}
            {aside ? (
              <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
                <div className="flex min-w-0 flex-col gap-6">{children}{actions}</div>
                <div className="flex min-w-0 flex-col gap-6">{aside}</div>
              </div>
            ) : <>{children}{actions}</>}
          </div>
        )}
      </main>
      <Footer />
    </div>
  )
}
