'use client'
// Kręgi pokrewieństwa: wiersz – pokolenie, w nim kręgi od najbliższego. Reguły w lib/kalendarz/kregi.ts.
import * as React from 'react'
import { KREGI, wKregach, type Miejsce } from '@/lib/kalendarz/kregi'

export function Kregi({ nazwa, miejsca, kto, wlaczone, malzonkowie, zaznaczeni, przelacz, przelaczMalzonkow, liczy }: {
    nazwa: string; miejsca: ReadonlyMap<string, Miejsce>
    /** osoby, których dotyczy wybór (żyjący albo zmarli) */
    kto: ReadonlySet<string>
    wlaczone: string[]; malzonkowie: boolean
    /** żyjący: kto jest już zaznaczony – licznik „3 z 4”; zmarli: brak, krąg obejmuje wszystkich */
    zaznaczeni?: ReadonlySet<string>
    przelacz: (krag: string) => void; przelaczMalzonkow: () => void
    /** kręgi policzone dla innej osoby niż wybrana – chwilę po zmianie */
    liczy: boolean
}) {
    const osoby = (k: string) => [...miejsca].filter(([id, m]) => kto.has(id) && wKregach(m, [k], malzonkowie)).map(([id]) => id)
    // pokolenia bez nikogo nie zajmują miejsca; włączony krąg zostaje widoczny, nawet gdy opustoszał
    const wiersze = KREGI.filter((w) => w.kregi.some(([k]) => wlaczone.includes(k) || osoby(k).length > 0))
    return (
        <div className="kr-kregi" role="group" aria-label={nazwa}>
            {!wiersze.length && <p className="pn-maly">{liczy ? 'Liczę pokrewieństwo…' : 'W drzewie nie ma krewnych tej osoby, których można tu wybrać.'}</p>}
            {wiersze.map((w) => (
                <div key={w.nazwa} className="kr-kregi-wiersz" role="group" aria-label={w.nazwa}>
                    <span className="kr-kregi-nazwa">{w.nazwa}</span>
                    <span className="pn-rzad">{w.kregi.map(([k, n]) => {
                        const L = osoby(k), wl = wlaczone.includes(k), ile = zaznaczeni ? L.filter((id) => zaznaczeni.has(id)).length : 0
                        return (
                            <button key={k} type="button" className="kr-krag" aria-pressed={wl} disabled={liczy || (!L.length && !wl)} onClick={() => przelacz(k)}>
                                <span aria-hidden="true" className="kr-ptaszek">{wl ? '✓' : ''}</span>{n} <span className="pn-maly">{zaznaczeni && (wl || ile > 0) ? `${ile} z ${L.length}` : L.length}</span>
                            </button>
                        )
                    })}</span>
                </div>
            ))}
            <label className="pn-wybor"><input type="checkbox" checked={malzonkowie} disabled={liczy} onChange={przelaczMalzonkow} />razem z ich małżonkami</label>
        </div>
    )
}
