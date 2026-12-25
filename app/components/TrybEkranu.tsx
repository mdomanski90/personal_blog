'use client'
// „Wróć” dla domowego tabletu (?ekran=1) – reguły w lib/ekran.ts. W układzie głównym, żeby działał na każdej stronie wizyty.
import * as React from 'react'
import { usePathname } from 'next/navigation'
import { BEZCZYNNOSC_MS, ileWstecz, jestEkran, KLUCZ_EKRANU, odczytajPoczatek, type PoczatekWizyty, type StanHistorii } from '@/lib/ekran'

function stanHistorii(): StanHistorii {
    const nawigacja = (window as unknown as { navigation?: { currentEntry?: { index: number } | null } }).navigation
    return { pozycja: nawigacja?.currentEntry?.index ?? null, dlugosc: window.history.length }
}
// sessionStorage bywa niedostępny (tryb prywatny) – wtedy tryb działa tylko na stronie z dopiskiem
function zapamietany(): PoczatekWizyty | null { try { return odczytajPoczatek(sessionStorage.getItem(KLUCZ_EKRANU)) } catch { return null } }
function zapamietaj(p: PoczatekWizyty | null) { try { if (p) sessionStorage.setItem(KLUCZ_EKRANU, JSON.stringify(p)); else sessionStorage.removeItem(KLUCZ_EKRANU) } catch { /* bez pamięci */ } }

/** Strona z dopiskiem zaczyna wizytę; kolejne korzystają z zapamiętanego początku. */
function poczatek(): PoczatekWizyty | null {
    const p = zapamietany()
    if (!jestEkran(window.location.search)) return p
    const h = stanHistorii()
    return h.pozycja == null && p ? p : h
}
const wsteczTeraz = () => { const p = poczatek(); return p ? ileWstecz(p, stanHistorii()) : 0 }
const nasluchuj = (f: () => void) => { window.addEventListener('pageshow', f); window.addEventListener('popstate', f); return () => { window.removeEventListener('pageshow', f); window.removeEventListener('popstate', f) } }

const RUCH = ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'keydown', 'input'] as const

export default function TrybEkranu() {
    const sciezka = usePathname()
    const wstecz = React.useSyncExternalStore(nasluchuj, wsteczTeraz, () => 0)
    const wroc = React.useCallback(() => {
        const n = wsteczTeraz()
        if (!n) return
        zapamietaj(null)
        window.history.go(-n)
    }, [])
    React.useEffect(() => { if (jestEkran(window.location.search)) zapamietaj(poczatek()) }, [sciezka])
    React.useEffect(() => {
        if (!wstecz) return
        let t = window.setTimeout(wroc, BEZCZYNNOSC_MS)
        const odNowa = () => { window.clearTimeout(t); t = window.setTimeout(wroc, BEZCZYNNOSC_MS) }
        for (const r of RUCH) window.addEventListener(r, odNowa, { passive: true, capture: true })
        return () => { window.clearTimeout(t); for (const r of RUCH) window.removeEventListener(r, odNowa, { capture: true }) }
    }, [wstecz, wroc, sciezka])
    if (!wstecz) return null
    return <button type="button" className="k-btn k-btn--l k-btn--glowny ekran-wroc" onClick={wroc}><span aria-hidden="true">←</span> Wróć</button>
}
