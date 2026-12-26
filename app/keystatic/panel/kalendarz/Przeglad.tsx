'use client'
// Przegląd rocznic (życzenie właściciela 26.12): cały rok dzień po dniu, kim jest każda osoba i wykluczanie na miejscu – jednej rocznicy
// albo całej osoby. Wykluczenie zmienia szkic ustawień; kalendarz na tablecie zmienia dopiero „zapisz zmiany”.
import * as React from 'react'
import type { Podglad, WierszPrzegladu } from '@/lib/kalendarz/panel'
import type { RodzajRocznicy } from '@/lib/kalendarz/ustawienia'

const DNI = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota']
const data = (iso: string) => new Date(`${iso}T12:00:00Z`)
const miesiac = (iso: string) => data(iso).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dzien = (iso: string) => data(iso).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l')
const TE: Record<RodzajRocznicy, string> = { urodziny: 'tylko urodziny', rocznica_urodzin: 'tylko rocznicę urodzin', rocznica_slubu: 'tylko rocznicę ślubu', rocznica_smierci: 'tylko rocznicę śmierci' }

export interface Wykluczenia { wylaczone: string[]; pominiete: string[] }
const wykluczony = (w: WierszPrzegladu, x: Wykluczenia) => x.pominiete.includes(w.klucz) || w.osoby.some((o) => x.wylaczone.includes(o.id))

/** Kolejne wiersze pogrupowane po kluczu (dane przychodzą posortowane po dniach). */
function grupuj<T>(L: T[], klucz: (x: T) => string): [string, T[]][] {
    const m = new Map<string, T[]>()
    for (const x of L) { const k = klucz(x); const g = m.get(k); if (g) g.push(x); else m.set(k, [x]) }
    return [...m]
}

function Wiersz({ w, x, zmien, odKogo }: { w: WierszPrzegladu; x: Wykluczenia; zmien: (z: Wykluczenia, komunikat: string) => void; odKogo: string | null }) {
    const [pytanie, ustawPytanie] = React.useState(false)
    const guzik = React.useRef<HTMLButtonElement>(null), pierwszy = React.useRef<HTMLButtonElement>(null), otwarto = React.useRef(false)
    React.useEffect(() => { if (pytanie) { otwarto.current = true; pierwszy.current?.focus() } else if (otwarto.current) { otwarto.current = false; guzik.current?.focus() } }, [pytanie])
    const wyk = wykluczony(w, x), osobno = w.osoby.filter((o) => x.wylaczone.includes(o.id))
    return (
        <li className="kr-wiersz">
            <span className="kr-kto">
                <span>{w.tytul}{w.kalendarz === 'zyjacy' && <span className="pn-tag">żyjący</span>}</span>
                <span className="pn-maly">{[w.ktoTo ?? (odKogo ? 'bez pokrewieństwa' : ''), w.lata, wyk && (osobno.length ? `wykluczona osoba: ${osobno.map((o) => o.nazwa).join(', ')}` : 'wykluczona ta rocznica')].filter(Boolean).join(' · ')}</span>
            </span>
            {wyk ? (
                <button type="button" className="pn-btn pn-btn-maly" aria-label={`przywróć: ${w.tytul}`} onClick={() => zmien({ pominiete: x.pominiete.filter((k) => k !== w.klucz), wylaczone: x.wylaczone.filter((id) => !w.osoby.some((o) => o.id === id)) }, `Przywrócono: ${w.tytul}.`)}>przywróć</button>
            ) : !pytanie ? (
                <button ref={guzik} type="button" className="pn-btn pn-btn-maly" aria-label={`wyklucz: ${w.tytul}`} onClick={() => ustawPytanie(true)}>wyklucz</button>
            ) : (
                <span className="pn-rzad kr-wybor" role="group" aria-label={`co wykluczyć: ${w.tytul}`} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); ustawPytanie(false) } }}>
                    <button ref={pierwszy} type="button" className="pn-btn pn-btn-maly" onClick={() => zmien({ ...x, pominiete: [...x.pominiete, w.klucz] }, `Wykluczono: ${w.tytul}.`)}>{TE[w.rodzaj]}</button>
                    {w.osoby.map((o) => <button key={o.id} type="button" className="pn-btn pn-btn-maly" onClick={() => zmien({ ...x, wylaczone: [...x.wylaczone, o.id] }, `Wykluczono wszystkie rocznice: ${o.nazwa}.`)}>{w.osoby.length > 1 ? `wszystko: ${o.nazwa}` : 'całą osobę'}</button>)}
                    <button type="button" className="pn-btn pn-btn-maly" onClick={() => ustawPytanie(false)}>anuluj</button>
                </span>
            )}
        </li>
    )
}

export function Przeglad({ p, x, zmien, odKogo }: { p: Podglad; x: Wykluczenia; zmien: (z: Wykluczenia) => void; odKogo: string | null }) {
    const [rok, ustawRok] = React.useState(false)
    const [tylkoWykluczone, ustawWykluczone] = React.useState(false)
    const [q, ustawQ] = React.useState('')
    const [kom, ustawKom] = React.useState('')
    const lista = React.useRef<HTMLDivElement>(null)
    const do30 = new Date(Date.parse(`${p.od}T00:00:00Z`) + 29 * 86_400_000).toISOString().slice(0, 10)
    const slowa = norm(q).split(/\s+/).filter(Boolean)
    const wOkresie = p.rok.filter((w) => rok || w.dnia <= do30)
    const wyk = p.rok.filter((w) => wykluczony(w, x)), sa = wOkresie.filter((w) => !wykluczony(w, x))
    // wykluczone zawsze z całego roku – inaczej osoba wykluczona latem zniknęłaby z listy „przywróć”
    const L = (tylkoWykluczone ? wyk : sa).filter((w) => slowa.every((s) => norm(`${w.tytul} ${w.ktoTo ?? ''} ${w.osoby.map((o) => o.nazwa).join(' ')}`).includes(s)))
    const zmiana = (z: Wykluczenia, komunikat: string) => { zmien(z); ustawKom(komunikat); lista.current?.focus() }
    return (
        <>
            <div className="pn-rzad kr-narz">
                <div className="pn-seg" role="group" aria-label="które rocznice">
                    <button type="button" aria-pressed={!tylkoWykluczone && !rok} onClick={() => { ustawWykluczone(false); ustawRok(false) }}>30 dni</button>
                    <button type="button" aria-pressed={!tylkoWykluczone && rok} onClick={() => { ustawWykluczone(false); ustawRok(true) }}>cały rok</button>
                    <button type="button" aria-pressed={tylkoWykluczone} onClick={() => ustawWykluczone(true)}>wykluczone · {wyk.length}</button>
                </div>
                <input className="pn-in pn-in-szukaj pn-rosnie" type="search" placeholder="szukaj: nazwisko, pokrewieństwo…" aria-label="szukaj w przeglądzie" value={q} onChange={(e) => ustawQ(e.target.value)} />
                <span className="pn-maly">rocznic: {L.length}</span>
            </div>
            <p className="pn-maly">{odKogo ? <>Pokrewieństwo względem: <b>{odKogo}</b>.</> : 'Wskaż wyżej, od kogo liczyć pokrewieństwo, a zobaczysz, kim jest każda osoba.'}</p>
            <p className="pn-maly kr-kom" role="status">{kom}</p>
            <div ref={lista} className="kr-lista" tabIndex={0} role="region" aria-label="przegląd rocznic">
                {!L.length && <p className="pn-szary kr-pusto">{q ? 'Nic nie pasuje do szukanego tekstu.' : tylkoWykluczone ? 'Nic nie jest wykluczone.' : 'Nie ma żadnej rocznicy dla tych ustawień.'}</p>}
                {grupuj(L, (w) => w.dnia.slice(0, 7)).map(([m, wMiesiacu]) => (
                    <section key={m} aria-label={miesiac(`${m}-15`)}>
                        <h3 className="kr-miesiac">{miesiac(`${m}-15`)}</h3>
                        {grupuj(wMiesiacu, (w) => w.dnia).map(([d, wDniu]) => (
                            <div key={d} className="kr-dzien">
                                <div className="kr-data"><b>{dzien(d)}</b><span className="pn-maly">{DNI[data(d).getUTCDay()]}</span></div>
                                <ul>{wDniu.map((w) => <Wiersz key={w.klucz} w={w} x={x} zmien={zmiana} odKogo={odKogo} />)}</ul>
                            </div>
                        ))}
                    </section>
                ))}
            </div>
        </>
    )
}
