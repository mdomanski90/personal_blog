'use client'
// Łatka spójności (25.12): „w tym formularzu” – spis sekcji obok długiego formularza Keystatic (na węższym ekranie pasek nad nim).
// Czyta nagłówki [data-sekcja] (SekcjaFormularza.tsx); sekcja z błędnym polem dostaje znak „!”, żeby błąd niżej nie umknął.
import * as React from 'react'

type Sekcja = { nazwa: string; blad: boolean }
/** Nagłówki sekcji; formularz z samych grup pól (wstępy działów) – nazwy grup. */
function naglowki(): { n: HTMLElement; nazwa: string }[] {
    const S = [...document.querySelectorAll<HTMLElement>('.pn-ks [data-sekcja]')].map((n) => ({ n, nazwa: n.dataset.sekcja ?? '' }))
    if (S.length) return S
    const G = [...document.querySelectorAll<HTMLElement>('.pn-ks form > [data-scrollable=true] > div > div > div > [role=group][aria-labelledby]')]
    return G.length < 5 ? [] : G.map((n) => ({ n, nazwa: document.getElementById(n.getAttribute('aria-labelledby') ?? '')?.textContent?.trim() ?? '' })).filter((x) => x.nazwa)
}
/** Czy między tym nagłówkiem a następnym jest pole z błędem (Keystatic opisuje je przez aria-invalid). */
const BLAD = '[aria-invalid=true], [data-validation-state=invalid]'
function maBlad(n: HTMLElement): boolean {
    if (!n.dataset.sekcja) return !!n.querySelector(BLAD)
    for (let e = n.parentElement?.nextElementSibling; e && !e.querySelector('[data-sekcja]'); e = e.nextElementSibling) if (e.querySelector(BLAD)) return true
    return false
}

export default function SpisSekcji({ sciezka }: { sciezka: string }) {
    const [sekcje, ustawSekcje] = React.useState<Sekcja[]>([])
    const [tu, ustawTu] = React.useState('')
    React.useEffect(() => {
        const ks = document.querySelector('.pn-ks')
        if (!ks) return
        let klatka = 0
        const licz = () => {
            klatka = 0
            const N = naglowki(), nowe = N.map((x) => ({ nazwa: x.nazwa, blad: maBlad(x.n) }))
            ustawSekcje((s) => (JSON.stringify(s) === JSON.stringify(nowe) ? s : nowe))
            const gora = ks.getBoundingClientRect().top + 160
            const okno = N[0]?.n.closest('[data-scrollable=true]')
            const dol = !!okno && okno.scrollTop > 0 && okno.scrollTop + okno.clientHeight >= okno.scrollHeight - 4
            const akt = dol ? N.at(-1) : N.filter((x) => x.n.getBoundingClientRect().top <= gora).at(-1) ?? N[0]
            ustawTu(akt?.nazwa ?? '')
        }
        const popros = () => { if (!klatka) klatka = requestAnimationFrame(licz) }
        popros()
        const obs = new MutationObserver(popros)
        obs.observe(ks, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-invalid', 'data-validation-state'] })
        ks.addEventListener('scroll', popros, true)
        return () => { obs.disconnect(); ks.removeEventListener('scroll', popros, true); cancelAnimationFrame(klatka) }
    }, [sciezka])
    if (sekcje.length < 2) return null
    const idz = (nazwa: string) => {
        const n = naglowki().find((x) => x.nazwa === nazwa)?.n
        n?.scrollIntoView({ block: 'start' })
        ;(n?.dataset.sekcja ? n : n?.querySelector<HTMLElement>('input, textarea'))?.focus({ preventScroll: true })
    }
    return (
        <nav className="ks-spis" aria-label="sekcje formularza">
            <span className="ks-spis-tytul">w tym formularzu</span>
            {sekcje.map((s) => (
                <button key={s.nazwa} type="button" aria-current={s.nazwa === tu ? 'true' : undefined} onClick={() => idz(s.nazwa)}>
                    {s.nazwa}{s.blad && <span className="ks-spis-blad" title="błędne pole">!<span className="pn-ukryte"> błędne pole</span></span>}
                </button>
            ))}
        </nav>
    )
}
