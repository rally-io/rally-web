import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useTripsCatalog } from './api/trips'
import { TripsExperience } from './components/TripsExperience'
import type { Lang } from './types'
import './styles/trips.css'

/** /trips: padel trips to events abroad. Bare route (own nav and footer), like the live board. */
export default function TripsPage() {
  const { t, i18n } = useTranslation()
  const lang: Lang = i18n.language === 'en' ? 'en' : 'he'
  const { data: catalog } = useTripsCatalog()

  useEffect(() => {
    const previous = document.title
    document.title = t('trips.documentTitle')
    return () => {
      document.title = previous
    }
  }, [t])

  const toggleLanguage = () => {
    const next = lang === 'he' ? 'en' : 'he'
    void i18n.changeLanguage(next)
    try {
      localStorage.setItem('rallyLang', next)
    } catch {
      /* storage blocked */
    }
  }

  if (!catalog) return <div className="min-h-screen bg-[#0b0b0d]" />
  // Keyed by language: the page's motion is wired once per render of the markup, so a switch remounts it.
  return <TripsExperience key={lang} catalog={catalog} lang={lang} onToggleLanguage={toggleLanguage} />
}
