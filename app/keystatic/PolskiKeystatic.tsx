'use client'
// Łatka spójności (25.12): podmiana angielskich napisów Keystatic na polskie (słownik i testy: lib/panel/keystatic-pl.ts).
// Tylko interfejs: teksty wpisane przez redakcję (edytor treści, pola, wiersze list z danymi) zostają nietknięte.
import * as React from 'react'
import { POCZATEK_SZKICU, poPolsku } from '@/lib/panel/keystatic-pl'

const ATRYBUTY = ['aria-label', 'placeholder', 'title', 'aria-roledescription']
/** Treść redakcji i własne części panelu – bez podmiany. */
const POZA = '[contenteditable=true], textarea, script, style, select, .pn-gora, .pn-bok, .pn-ikony, .wm, .ks-spis'
/** Wiersz listy z pozycją redakcji (React Aria daje mu klucz) – tytuł „Table” ma zostać „Table”. */
const DANE = '[role=row][data-key], [role=rowheader]'

function tekst(n: Text) {
    const e = n.parentElement
    if (!e || (e.closest(POZA) && !e.matches('.ProseMirror-placeholder'))) return
    if (n.data === POCZATEK_SZKICU[0]) { n.data = POCZATEK_SZKICU[1]; return }
    const pl = poPolsku(n.data)
    if (pl === null || pl === n.data || (e.closest(DANE) && !e.closest('button, [role=button]'))) return
    n.data = pl
}
function atrybuty(e: Element) {
    if (e.closest('.pn-gora, .pn-bok, .pn-ikony, .ks-spis')) return
    for (const a of ATRYBUTY) { const v = e.getAttribute(a); const pl = v ? poPolsku(v) : null; if (pl !== null && pl !== v) e.setAttribute(a, pl) }
}
/** Przycisk „+” na końcu paska edytora nie ma w Keystatic żadnej nazwy (czytnik ekranu mówił sam „przycisk”). */
function nazwijPlus() {
    document.querySelectorAll('.pn-ks button[aria-haspopup=true]:not([aria-label]):not([aria-labelledby]), .pn-ks-opis button[aria-haspopup=true]:not([aria-label]):not([aria-labelledby])').forEach((b) => { if (!b.textContent?.trim()) b.setAttribute('aria-label', 'Wstaw do tekstu') })
}
function galaz(n: Node) {
    if (n.nodeType === Node.TEXT_NODE) { tekst(n as Text); return }
    if (!(n instanceof Element)) return
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
    for (let x: Node | null = n; x; x = w.nextNode()) { if (x.nodeType === Node.TEXT_NODE) tekst(x as Text); else atrybuty(x as Element) }
}

/** Montowany tylko na stronach Keystatic. Obserwuje cały <body>, bo menu, okna i komunikaty otwierają się poza formularzem. */
export default function PolskiKeystatic() {
    React.useEffect(() => {
        galaz(document.body); nazwijPlus()
        const obs = new MutationObserver((L) => {
            for (const m of L) {
                if (m.type === 'characterData') tekst(m.target as Text)
                else if (m.type === 'attributes') atrybuty(m.target as Element)
                else m.addedNodes.forEach(galaz)
            }
            if (L.some((m) => m.type === 'childList')) nazwijPlus()
        })
        obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATRYBUTY })
        return () => obs.disconnect()
    }, [])
    return null
}
