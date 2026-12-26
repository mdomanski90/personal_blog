'use client'
// „Wróć” dla domowego tabletu (?ekran=1) – reguły w lib/ekran.ts. W układzie głównym, żeby działał na każdej stronie wizyty.
import * as React from 'react'
import { usePathname } from 'next/navigation'
import { BEZCZYNNOSC_MS, CZEKANIE_NA_POWROT_MS, ileWstecz, jestEkran, KLUCZ_EKRANU, LUZ_DOTYKU_PX, odczytajPoczatek, poczatekWizyty, type PoczatekWizyty, type StanHistorii } from '@/lib/ekran'

function stanHistorii(): StanHistorii {
    const nawigacja = (window as unknown as { navigation?: { currentEntry?: { index: number } | null; entries(): unknown[] } }).navigation
    const pozycja = nawigacja?.currentEntry?.index ?? null
    return { pozycja, naprzod: pozycja == null ? 0 : nawigacja!.entries().length - 1 - pozycja, dlugosc: window.history.length }
}
// sessionStorage bywa niedostępny (tryb prywatny) – wtedy tryb działa tylko na stronie z dopiskiem
function zapamietany(): PoczatekWizyty | null { try { return odczytajPoczatek(sessionStorage.getItem(KLUCZ_EKRANU)) } catch { return null } }
function zapamietaj(p: PoczatekWizyty | null) { try { if (p) sessionStorage.setItem(KLUCZ_EKRANU, JSON.stringify(p)); else sessionStorage.removeItem(KLUCZ_EKRANU) } catch { /* bez pamięci */ } }

/** Początek trwającej wizyty; strona z dopiskiem może dopiero ją zaczynać. */
function poczatek(): PoczatekWizyty | null {
    const p = zapamietany()
    return jestEkran(window.location.search) ? poczatekWizyty(p, stanHistorii(), Date.now()) : p
}
const wsteczTeraz = () => { const p = poczatek(); return p ? ileWstecz(p, stanHistorii()) : 0 }
const nasluchuj = (f: () => void) => { window.addEventListener('pageshow', f); window.addEventListener('popstate', f); return () => { window.removeEventListener('pageshow', f); window.removeEventListener('popstate', f) } }

const RUCH = ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'keydown', 'input'] as const

export default function TrybEkranu() {
    const sciezka = usePathname()
    const wstecz = React.useSyncExternalStore(nasluchuj, wsteczTeraz, () => 0)
    const [wraca, ustawWraca] = React.useState(false)
    const wDrodze = React.useRef(false)
    const zwloka = React.useRef(0)
    const dotyk = React.useRef<{ x: number; y: number } | null>(null)
    const zwolnij = React.useCallback(() => { window.clearTimeout(zwloka.current); wDrodze.current = false; ustawWraca(false) }, [])
    // jedna funkcja dla dotknięcia i dla samoczynnego powrotu
    const wroc = React.useCallback(() => {
        const n = wsteczTeraz()
        if (!n || wDrodze.current) return
        wDrodze.current = true
        ustawWraca(true)
        zwloka.current = window.setTimeout(zwolnij, CZEKANIE_NA_POWROT_MS)
        window.history.go(-n)
    }, [zwolnij])
    React.useEffect(() => {
        // wizyta kończy się dopiero, gdy powrót naprawdę opuścił stronę – inaczej przycisk zostaje
        const opuszczona = () => { if (wDrodze.current) zapamietaj(null) }
        window.addEventListener('pagehide', opuszczona)
        window.addEventListener('pageshow', zwolnij)
        return () => { window.removeEventListener('pagehide', opuszczona); window.removeEventListener('pageshow', zwolnij) }
    }, [zwolnij])
    React.useEffect(() => {
        const p = poczatek()
        if (p) zapamietaj({ ...p, kiedy: Date.now() })
    }, [sciezka])
    React.useEffect(() => {
        if (!wstecz || wraca) return
        let t = window.setTimeout(wroc, BEZCZYNNOSC_MS)
        const odNowa = () => { window.clearTimeout(t); t = window.setTimeout(wroc, BEZCZYNNOSC_MS) }
        for (const r of RUCH) window.addEventListener(r, odNowa, { passive: true, capture: true })
        return () => { window.clearTimeout(t); for (const r of RUCH) window.removeEventListener(r, odNowa, { capture: true }) }
    }, [wstecz, wraca, wroc, sciezka])
    if (!wstecz) return null
    // cały róg ekranu jest przyciskiem, widoczna pastylka leży w środku. Dotyk z lekkim przesunięciem nie daje „click”, stąd onTouchEnd.
    return (
        <button type="button" className="ekran-wroc" aria-disabled={wraca || undefined} onClick={wroc}
            onTouchStart={(e) => { const t = e.touches[0]; dotyk.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null }}
            onTouchEnd={(e) => {
                const p = dotyk.current, t = e.changedTouches[0]
                dotyk.current = null
                if (p && Math.hypot(t.clientX - p.x, t.clientY - p.y) <= LUZ_DOTYKU_PX) wroc()
            }}>
            <span className={`k-btn k-btn--l k-btn--glowny ekran-wroc-znak${wraca ? ' ekran-wroc-znak--wraca' : ''}`}>
                {wraca ? 'Wracam…' : <><span aria-hidden="true">←</span> Wróć</>}
            </span>
        </button>
    )
}
