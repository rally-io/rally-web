import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { APP_STORE_URL, PLAY_STORE_URL } from '@/lib/appLinks'
import type { TripsCatalog } from '../api/trips'
import { dateText, month, season, shortWhen, summary as summaryOf, type PadelEvent } from '../data/mockEvents'
import { mountTrips, type ClientData } from '../scene/mountTrips'
import type { Lang } from '../types'
import { EventSource } from './EventSource'
import { Tx } from './Tx'

const pad = (n: number) => String(n).padStart(2, '0')
const MATCH_QUESTIONS = [
  { key: 'mode', options: [['watch', 'watch'], ['play', 'play'], ['both', 'both']] },
  { key: 'season', options: [['q1', 'q1'], ['q2', 'q2'], ['q3', 'q3'], ['q4', 'q4']] },
  { key: 'budget', options: [['1000', 'b1000'], ['2000', 'b2000'], ['any', 'bany']] },
] as const
const photo = (base: string, size: 960 | 1920) => `/trips/photos/events/${base}-${size}.webp`
const srcSet = (base: string) => `${photo(base, 960)} 960w, ${photo(base, 1920)} 1920w`

interface Props {
  catalog: TripsCatalog
  lang: Lang
  onToggleLanguage: () => void
}

/**
 * The Trips landing: hero, the scroll flight over the featured events, the ring of all events around the
 * globe, the event page (a dialog), the matcher and the app close. React renders the markup once;
 * `mountTrips` adds the motion. The parent keys this component by language, so a switch remounts it.
 */
export function TripsExperience({ catalog, lang, onToggleLanguage }: Props) {
  const { t } = useTranslation()
  const rootRef = useRef<HTMLDivElement>(null)
  const [initialHash] = useState(() => window.location.hash)
  const { events, featured: featuredIds } = catalog
  const featured = featuredIds.map((id) => events.find((e) => e.id === id)).filter((e): e is PadelEvent => !!e)
  const first = events[0]

  const raw = { interpolation: { escapeValue: false } }
  const expectedShort = t('trips.expectedShort')
  const short = (e: PadelEvent) => shortWhen(e, lang, expectedShort)
  const summary = (e: PadelEvent) => summaryOf(e, lang, (count, price) => t('trips.summary', { count, price, ...raw }))

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const data: ClientData = {
      locale: lang === 'he' ? 'he-IL' : 'en-US',
      rtl: lang === 'he',
      hash: initialHash,
      home: catalog.home,
      featured: catalog.featured,
      events: catalog.events.map((e) => ({
        id: e.id,
        lat: e.lat,
        lon: e.lon,
        name: e.name[lang],
        city: e.city[lang],
        country: e.country[lang],
        venue: e.venue[lang],
        when: dateText(e, lang),
        short: short(e),
        expected: e.date.status === 'expected',
        line: e.line[lang],
        modes: e.modes,
        month: month(e),
        season: season(e),
        summary: summary(e),
        photo: e.media.photo,
        alt: e.media.alt[lang],
        video: e.media.video ? { src: e.media.video.src, poster: e.media.video.poster } : null,
        packages: e.packages.map((p) => ({ id: p.id, name: p.name[lang], price: p.price })),
      })),
      text: {
        expected: t('trips.expected'),
        bestFit: t('trips.bestFit'),
        closePick: t('trips.closePick', { event: '{event}', package: '{package}', ...raw }),
      },
    }
    document.documentElement.classList.add('trips-page')
    const dispose = mountTrips(root, data)
    return () => {
      dispose()
      document.documentElement.classList.remove('trips-page', 'is-static')
      // The next page (or the other language) starts at its top, not deep inside the flight.
      window.scrollTo(0, 0)
    }
    // Mounted once per language (the parent keys this component by it); the catalog is static mock data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const expectedTag = (e: PadelEvent) =>
    e.date.status === 'expected' ? <span className="tag tag--expected">{t('trips.expected')}</span> : null

  return (
    <div className="trips-root" ref={rootRef} lang={lang} dir={lang === 'he' ? 'rtl' : 'ltr'}>
      <a className="skip" href="#route">
        {t('trips.skip')}
      </a>
      <canvas id="earth" aria-hidden="true" />

      <header className="nav">
        <a className="nav__brand" href="#top" aria-label={t('trips.navHome')}>
          <img className="nav__logo" src="/trips/rally-logo.png" alt="" width={40} height={40} />
          <span lang="en">Rally</span>
        </a>
        <nav className="nav__links" aria-label={t('trips.navLabel')}>
          <button type="button" className="nav__lang" onClick={onToggleLanguage} lang={lang === 'he' ? 'en' : 'he'}>
            {t('trips.navLang')}
          </button>
          <a className="nav__cta" href="#get">
            {t('trips.navApp')}
          </a>
        </nav>
      </header>

      <main>
        <section className="hero" id="top">
          <div className="hero__copy">
            <p className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              <Tx text={t('trips.eyebrow')} lang={lang} />
            </p>
            <h1 className="display hero__title">{t('trips.h1')}</h1>
            <p className="hero__lede">{t('trips.lede')}</p>
            <p className="hero__actions">
              <a className="btn" href="#match">
                {t('trips.heroCta')}
              </a>
              <a className="hero__all" href="#all">
                {t('trips.index')}
              </a>
            </p>
          </div>
          <p className="hero__cue" aria-hidden="true">
            <span>{t('trips.heroCue')}</span>
          </p>
        </section>

        <ol className="route" id="route" aria-label={t('trips.routeLabel')}>
          {featured.map((e, i) => (
            <li className="stop" id={`stop-${e.id}`} data-stop={e.id} key={e.id}>
              <div className="stop__view">
                <p className="stop__leg" aria-hidden="true">
                  <span className="stop__count num">
                    <span dir="ltr">
                      {pad(i + 1)} / {pad(featured.length)}
                    </span>{' '}
                    · {short(e)}
                  </span>
                  <span className="display">{e.city[lang]}</span>
                  <span lang="en">{e.name[lang]}</span>
                </p>
                <div className="stop__photo">
                  <img
                    src={photo(e.media.photo, 1920)}
                    srcSet={srcSet(e.media.photo)}
                    sizes="100vw"
                    alt={e.media.alt[lang]}
                    width={1920}
                    height={1280}
                    loading={i === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                  />
                </div>
                <div className="stop__info">
                  <h2 className="display stop__name" lang="en">
                    {e.name[lang]}
                  </h2>
                  <p className="stop__meta">
                    <span>
                      {e.city[lang]} · <Tx text={e.venue[lang]} lang={lang} />
                    </span>
                    <span>
                      {expectedTag(e)} {dateText(e, lang)}
                    </span>
                  </p>
                  <p className="stop__line">
                    <Tx text={e.line[lang]} lang={lang} />
                  </p>
                  <p className="stop__price">
                    <span className="num">{summary(e)}</span>
                    <span className="tag tag--line">{t('trips.demoPrice')}</span>
                  </p>
                  <button className="btn" type="button" data-see={e.id}>
                    {t('trips.stopCta')}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ol>

        <section className="all" id="all" aria-labelledby="all-title">
          <div className="all__stage" data-orbit>
            <header className="all__head">
              <h2 className="display all__title" id="all-title">
                {t('trips.index')}
              </h2>
              <p className="all__text">{t('trips.allText')}</p>
            </header>

            <ol className="orbit" aria-label={t('trips.orbitLabel')}>
              {events.map((e) => (
                <li key={e.id}>
                  <button
                    className="orbit__tile"
                    type="button"
                    data-orbit-tile
                    data-pick={e.id}
                    aria-label={`${e.name[lang]}, ${e.city[lang]}, ${short(e)}`}
                  >
                    <img src={photo(e.media.photo, 960)} alt="" width={960} height={640} loading="lazy" decoding="async" draggable={false} />
                    <span className="orbit__label" aria-hidden="true">
                      <span className="orbit__name">
                        <span lang="en">{e.name[lang]}</span>
                      </span>
                      <span className="orbit__date num">{short(e)}</span>
                    </span>
                    <span className="orbit__shade" data-shade aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>

            <div className="orbit__caption" data-orbit-ignore>
              <p className="orbit__count num" dir="ltr" aria-hidden="true">
                <span data-orbit-count>01</span> / {pad(events.length)}
              </p>
              <p className="visually-hidden" data-orbit-status aria-live="polite" />
              <div className="orbit__words">
                <p className="display orbit__city" data-orbit-name lang="en">
                  {first.name[lang]}
                </p>
                <p className="orbit__meta">
                  <span data-orbit-city>{first.city[lang]}</span>
                  <span data-orbit-when>
                    {expectedTag(first)} {dateText(first, lang)}
                  </span>
                  <span>
                    <span className="num" data-orbit-summary>
                      {summary(first)}
                    </span>{' '}
                    <span className="tag tag--line">{t('trips.demoPrice')}</span>
                  </span>
                </p>
              </div>
              <p className="orbit__actions">
                <button className="orbit__step" type="button" data-orbit-prev aria-label={t('trips.orbitPrev')}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M15 5l-7 7 7 7" />
                  </svg>
                </button>
                <button className="btn" type="button" data-orbit-open>
                  {t('trips.orbitOpen')}
                </button>
                <button className="orbit__step" type="button" data-orbit-next aria-label={t('trips.orbitNext')}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </p>
            </div>

            <p className="orbit__hint" aria-hidden="true">
              {t('trips.orbitHint')}
            </p>
          </div>
        </section>

        <section className="match" id="match" aria-labelledby="match-title">
          <img
            className="backdrop"
            src="/trips/photos/padel-court-1920.webp"
            srcSet="/trips/photos/padel-court-960.webp 960w, /trips/photos/padel-court-1920.webp 1920w"
            sizes="100vw"
            alt=""
            width={1920}
            height={1280}
            loading="lazy"
            decoding="async"
          />
          <div className="match__inner">
            <div className="match__head">
              <h2 className="display match__title" id="match-title">
                {t('trips.matchTitle')}
              </h2>
              <p className="match__text">{t('trips.matchText')}</p>
            </div>

            <form className="match__form" data-match onSubmit={(event) => event.preventDefault()}>
              {MATCH_QUESTIONS.map((q) => (
                <fieldset className="match__q" key={q.key}>
                  <legend>{t(`trips.q.${q.key}`)}</legend>
                  <div className="match__options">
                    {q.options.map(([value, label]) => (
                      <label className="option" key={value}>
                        <input type="radio" name={q.key} value={value} />
                        <span>{t(`trips.q.${label}`, raw)}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </form>

            <div className="match__result" aria-live="polite">
              <p className="match__hint" data-match-hint>
                {t('trips.matchEmpty')}
              </p>
              <div className="match__answer" data-match-answer hidden>
                <p className="match__label">{t('trips.matchResult')}</p>
                <p className="display match__city" data-match-name lang="en" />
                <p className="match__why" data-match-why />
                <p className="match__package">
                  <span className="match__label">{t('trips.matchPackage')}</span>
                  <span className="match__pkg">
                    <span data-match-package /> · <span className="num" data-match-price />
                    <span className="tag tag--line">{t('trips.demoPrice')}</span>
                  </span>
                </p>
                <button className="btn" type="button" data-match-go>
                  {t('trips.matchGo')}
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="close" id="get" aria-labelledby="get-title">
          <img
            className="backdrop"
            src="/trips/photos/padel-net-1920.webp"
            srcSet="/trips/photos/padel-net-960.webp 960w, /trips/photos/padel-net-1920.webp 1920w"
            sizes="100vw"
            alt=""
            width={1920}
            height={1280}
            loading="lazy"
            decoding="async"
          />
          <div className="close__inner">
            <p className="close__pick" data-close-pick aria-live="polite" />
            <h2 className="display close__title" id="get-title">
              {t('trips.closeTitle')}
            </h2>
            <p className="close__text">{t('trips.closeText')}</p>
            <div className="close__stores">
              <a className="btn" href={APP_STORE_URL} rel="noopener">
                {t('trips.storeApple')}
              </a>
              <a className="btn btn--line" href={PLAY_STORE_URL} rel="noopener">
                {t('trips.storeGoogle')}
              </a>
            </div>
            <p className="close__more">
              <a href="https://www.instagram.com/rallypadel.app" rel="noopener">
                <Tx text={t('trips.instagram')} lang={lang} />
              </a>
              <Link to="/">
                <Tx text={t('trips.site')} lang={lang} />
              </Link>
            </p>
          </div>
          <footer className="foot">
            <p>
              © <span lang="en">Rally Padel</span>
            </p>
            <p>
              <Tx text={t('trips.footer')} lang={lang} />{' '}
              <a href="/trips/photos/CREDITS.md" rel="noopener">
                {t('trips.credits')}
              </a>
            </p>
          </footer>
        </section>
      </main>

      <nav className="rail" aria-label={t('trips.routeLabel')}>
        <ol>
          {featured.map((e) => (
            <li key={e.id}>
              <a href={`#stop-${e.id}`} data-jump={e.id}>
                <span lang="en">{e.name[lang]}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <a className="index-open" href="#all">
        {t('trips.index')}
      </a>

      {/* data-lenis-prevent: the page's smooth scroll is paused while an event is open and would otherwise swallow wheel and touch scrolling here. */}
      <dialog className="place" data-place data-lenis-prevent aria-labelledby="place-title">
        <div className="place__top">
          <button className="place__back" type="button" data-place-close>
            {t('trips.placeBack')}
          </button>
        </div>
        <article className="event">
          <header className="event__head">
            <div className="event__photo">
              <img data-place-img src={photo(first.media.photo, 960)} alt="" width={1920} height={1280} loading="lazy" decoding="async" />
            </div>
            <div className="event__titles" data-place-titles>
              <h2 className="display event__title" id="place-title" data-place-title tabIndex={-1} lang="en" />
              <div data-place-head />
            </div>
          </header>
          <div className="event__body" data-place-body />
        </article>
        <div className="pkg-bar" data-pkg-bar>
          <p className="pkg-bar__text">
            <span data-bar-name /> · <span className="num" data-bar-price />
            <span className="tag tag--line">{t('trips.demoPrice')}</span>
          </p>
          <a className="btn" href="#get" data-bar-cta>
            <Tx text={t('trips.pkgCta')} lang={lang} />
            <span className="visually-hidden">
              : <span data-bar-label />
            </span>
          </a>
        </div>
      </dialog>

      <div hidden>
        {events.map((e) => (
          <EventSource key={e.id} event={e} lang={lang} />
        ))}
      </div>

      <div className="veil" aria-hidden="true" />
    </div>
  )
}
