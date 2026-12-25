'use client'
// Warsztat (25.12): podłączenie lib/panel/edycja.ts do edytora w Reakcie – wczytanie, skróty klawiszy, ostrzeżenie przed utratą zmian.
import * as React from 'react'
import { Edycja, type Szkic, type Zrodla } from '@/lib/panel/edycja'
import type { RodzajSzkicu } from '@/lib/panel/szkice'

export function szkicNaSerwerze<T, W>(rodzaj: RodzajSzkicu, id: string): Zrodla<T, W>['szkic'] {
    const url = `/api/keystatic/panel/szkic?rodzaj=${rodzaj}&id=${encodeURIComponent(id)}`
    return {
        wczytaj: async () => { const r = await fetch(url, { cache: 'no-store' }); return r.ok ? ((await r.json()) as Szkic<T, W> | null) : null },
        zapisz: async (s) => { const r = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) }); return r.ok ? ((await r.json()) as { czas: string }).czas : null },
        usun: async () => { await fetch(url, { method: 'DELETE' }) },
    }
}

/** Pole, które samo obsługuje cofanie (edytor tekstu ProseMirror w opisie). */
const wlasneCofanie = (t: EventTarget | null) => t instanceof HTMLElement && t.isContentEditable

/** `skroty` false – edytor ma własną obsługę klawiatury (plan: Ctrl+Z tylko poza polami tekstowymi). */
export function useEdycja<T extends object, W>(utworz: () => Zrodla<T, W>, skroty = true) {
    const [e] = React.useState(() => new Edycja<T, W>(utworz()))
    const widok = React.useSyncExternalStore(e.subskrybuj, e.podglad, e.podglad)
    const [porownanie, ustawPorownanie] = React.useState(false)
    React.useEffect(() => { void e.wczytaj() }, [e])
    const zapisz = React.useCallback(async () => {
        if (e.podglad().roznice.length) { ustawPorownanie(true); return false }
        const ok = await e.zapisz()
        if (!ok && e.podglad().roznice.length) ustawPorownanie(true)
        return ok
    }, [e])
    React.useEffect(() => {
        const k = (ev: KeyboardEvent) => {
            if (!skroty || !(ev.ctrlKey || ev.metaKey) || ev.altKey) return
            const z = ev.key.toLowerCase()
            if (z === 's') { ev.preventDefault(); void zapisz(); return }
            if (wlasneCofanie(ev.target) || (ev.target instanceof HTMLElement && ev.target.closest('dialog'))) return
            if (z === 'z') { ev.preventDefault(); if (ev.shiftKey) e.ponow(); else e.cofnij() }
            else if (z === 'y') { ev.preventDefault(); e.ponow() }
        }
        const przed = (ev: BeforeUnloadEvent) => { if (e.grozaStrata()) { void e.wyslijSzkic(); ev.preventDefault() } }
        const ukryta = () => { if (document.visibilityState === 'hidden' && e.grozaStrata()) void e.wyslijSzkic() }
        window.addEventListener('keydown', k); window.addEventListener('beforeunload', przed); document.addEventListener('visibilitychange', ukryta)
        return () => { window.removeEventListener('keydown', k); window.removeEventListener('beforeunload', przed); document.removeEventListener('visibilitychange', ukryta) }
    }, [e, zapisz, skroty])
    return { ...widok, zmien: e.zmien, zapamietaj: e.zapamietaj, cofnijZmiane: e.cofnij, ponowZmiane: e.ponow, zapisz, porzuc: e.porzuc, odswiez: e.odswiez, rozstrzygnij: e.rozstrzygnij, porownanie, ustawPorownanie }
}
export type EdycjaPanelu<T extends object> = ReturnType<typeof useEdycja<T, unknown>>
