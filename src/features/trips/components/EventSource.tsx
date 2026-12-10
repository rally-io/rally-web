import { useTranslation } from 'react-i18next'
import { HOTEL, dateText, formatPrice, type Mode, type Package, type PadelEvent } from '../data/mockEvents'
import type { Lang } from '../types'
import { Tx } from './Tx'

const pickOf = (packages: Package[]) => packages.find((p) => p.pick) ?? packages[0]
const youtube = (id: string, start: number) => `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}`

/**
 * The content of one event page, rendered hidden. `mountTrips` clones its two parts (`head`, `body`) into
 * the dialog shell when the event opens; ids are added to the clone only, so the hidden copy never
 * duplicates them.
 */
export function EventSource({ event: ev, lang }: { event: PadelEvent; lang: Lang }) {
  const { t } = useTranslation()
  const pick = pickOf(ev.packages)
  const highlight = ev.highlights[0]
  const modeLabel = (modes: Mode[]) =>
    modes.length > 1 ? t('trips.both') : modes[0] === 'play' ? t('trips.play') : t('trips.watch')

  return (
    <div data-event-source={ev.id}>
      <div className="event__sub" data-part="head">
        <p className="event__series">
          <Tx text={ev.series[lang]} lang={lang} />
        </p>
        <p className="event__when">
          {ev.date.status === 'expected' && <span className="tag tag--expected">{t('trips.expected')}</span>} {dateText(ev, lang)}
        </p>
        <p className="event__venue">
          <Tx text={ev.venue[lang]} lang={lang} />
        </p>
      </div>

      <div className="event__main" data-part="body">
        {highlight && (
          <div className="event__watch">
            <div className="event__player" data-player>
              <button
                className="btn btn--line event__play"
                type="button"
                data-highlight={highlight.id}
                data-start={highlight.start}
                data-title={highlight.title[lang]}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M8 5.5v13l10.5-6.5z" />
                </svg>
                {t('trips.watchVideo')}
              </button>
            </div>
            <p className="event__clip">
              <span>
                <Tx text={highlight.title[lang]} lang={lang} />
              </span>
              <span lang="en">{highlight.channel}</span>
              <a href={youtube(highlight.id, highlight.start)} rel="noopener" target="_blank">
                <Tx text={t('trips.watchOnYoutube')} lang={lang} />
              </a>
            </p>
          </div>
        )}

        <ul className="event__facts">
          <li>
            <Tx text={`${ev.city[lang]}, ${ev.country[lang]}`} lang={lang} />
          </li>
          <li>{modeLabel(ev.modes)}</li>
          <li>
            <span className="tag tag--line">{t('trips.demo')}</span>
          </li>
        </ul>

        <p className="event__line">
          <Tx text={ev.line[lang]} lang={lang} />
        </p>

        <section className="event__included">
          <h3 className="event__h">{t('trips.included')}</h3>
          <ul>
            {ev.included.map((item, i) => (
              <li key={i}>
                <Tx text={item[lang]} lang={lang} />
              </li>
            ))}
          </ul>
          <p className="event__note">{ev.note[lang]}</p>
        </section>

        <section className="event__packages">
          <h3 className="event__h">{t('trips.packagesTitle')}</h3>
          <div className="pkg-pager" role="group" aria-label={t('trips.packagesTitle')}>
            {ev.packages.map((p) => (
              <button
                type="button"
                key={p.id}
                data-pkg-go={p.id}
                aria-controls={`pkg-${ev.id}-${p.id}`}
                aria-current={String(p.id === pick.id) as 'true' | 'false'}
              >
                {p.name[lang]}
              </button>
            ))}
          </div>
          <ol className="packages" style={{ '--n': ev.packages.length } as React.CSSProperties}>
            {ev.packages.map((p) => {
              const top = p.id === pick.id
              return (
                <li className={top ? 'pkg pkg--fit' : 'pkg'} data-pkg={p.id} key={p.id}>
                  <p className="pkg__flag" data-pkg-flag>
                    {top ? t('trips.ourPick') : ''}
                  </p>
                  <h4 className="pkg__name">{p.name[lang]}</h4>
                  <dl className="pkg__rows">
                    <div className="pkg__row">
                      <dt>{t('trips.rowNights')}</dt>
                      <dd>{t('trips.nightsN', { n: p.nights })}</dd>
                    </div>
                    <div className="pkg__row">
                      <dt>{t('trips.rowHotel')}</dt>
                      <dd>{HOTEL[p.hotel][lang]}</dd>
                    </div>
                    <div className="pkg__row">
                      <dt>{t('trips.rowSeats')}</dt>
                      <dd>{p.seats ? <Tx text={p.seats[lang]} lang={lang} /> : '—'}</dd>
                    </div>
                    <div className="pkg__row">
                      <dt>{t('trips.rowPlay')}</dt>
                      <dd>{p.play ? <Tx text={p.play[lang]} lang={lang} /> : '—'}</dd>
                    </div>
                    <div className="pkg__row">
                      <dt>{t('trips.rowExtras')}</dt>
                      <dd>
                        {p.extras.length ? (
                          <ul className="pkg__extras">
                            {p.extras.map((x, i) => (
                              <li key={i}>
                                <Tx text={x[lang]} lang={lang} />
                              </li>
                            ))}
                          </ul>
                        ) : (
                          '—'
                        )}
                      </dd>
                    </div>
                    <div className="pkg__row pkg__row--price">
                      <dt>{t('trips.rowPrice')}</dt>
                      <dd>
                        <span className="pkg__price num">{formatPrice(p.price, lang)}</span>
                        <span className="tag tag--line">{t('trips.demoPrice')}</span>
                      </dd>
                    </div>
                  </dl>
                  <a className={top ? 'btn pkg__cta' : 'btn pkg__cta btn--line'} href="#get" data-package={p.id} data-event={ev.id}>
                    <Tx text={t('trips.pkgCta')} lang={lang} />
                    <span className="visually-hidden">: {p.name[lang]}</span>
                  </a>
                </li>
              )
            })}
          </ol>
        </section>
      </div>
    </div>
  )
}
