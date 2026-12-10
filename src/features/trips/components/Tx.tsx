import type { Lang } from '../types'

// Hebrew text with Latin names inside it: every Latin run (brand, event, venue) goes into
// `<span lang="en">` so it is read and hyphenated as English. English text is rendered as is.
const LATIN = /[A-Za-zÀ-ÖØ-öø-ÿ0-9][A-Za-zÀ-ÖØ-öø-ÿ0-9'’.]*(?:[  /,&+:–-]+[A-Za-zÀ-ÖØ-öø-ÿ0-9][A-Za-zÀ-ÖØ-öø-ÿ0-9'’.]*)*/g

function splitLatin(text: string, lang: Lang): { text: string; en: boolean }[] {
  if (lang !== 'he') return [{ text, en: false }]
  const parts: { text: string; en: boolean }[] = []
  let at = 0
  for (const match of text.matchAll(LATIN)) {
    // Numbers alone are neutral: only runs with a Latin letter are marked.
    // A closing full stop or apostrophe belongs to the Hebrew sentence, not to the name.
    const run = match[0].replace(/['’.]+$/, '')
    if (!/[A-Za-zÀ-ÖØ-öø-ÿ]/.test(run)) continue
    if (match.index! > at) parts.push({ text: text.slice(at, match.index), en: false })
    parts.push({ text: run, en: true })
    at = match.index! + run.length
  }
  if (at < text.length) parts.push({ text: text.slice(at), en: false })
  return parts
}

/** One inline box, so a flex row never splits a mixed Hebrew/Latin string apart. */
export function Tx({ text, lang }: { text: string; lang: Lang }) {
  return (
    <span className="tx">
      {splitLatin(text, lang).map((p, i) => (p.en ? <span key={i} lang="en">{p.text}</span> : p.text))}
    </span>
  )
}
