'use client'
// Warsztat (25.12, decyzja 4): źródła przy zdarzeniu i przy osobie – pastylki, okno „dodaj źródło” (z naszego archiwum, użyte
// wcześniej, nowe) i okno poprawki. Format zapisu: lib/osoby/cytaty.ts.
import * as React from 'react'
import { adresAncestry, type Cytat, type Zrodlo } from '@/lib/osoby/model'
import { adresMaterialu, adresZPola, bezpiecznyAdres, materialCytatu, nazwaZrodla, opisCytatu, PRZEDROSTEK_ZRODLA } from '@/lib/osoby/cytaty'
import { Okno } from '../../panel/okno'
import { wyslij } from '../wspolne'

export type MaterialDoZrodla = { id: string; nazwa: string; rodzajNazwa: string; czas: string | null }
export type Slowniki = {
    zrodla: Record<string, Zrodlo>
    materialy: MaterialDoZrodla[] | null
    nazwy: Record<string, string>
    noweZrodlo: (z: Zrodlo) => void
}
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l')
const pasuje = (t: string, q: string) => norm(q).split(/\s+/).filter(Boolean).every((s) => norm(t).includes(s))

/** Pastylki źródeł z przyciskiem „+ źródło”; `wymagane` – napis „bez źródła”, gdy nie ma żadnego (tylko panel). */
export function PastylkiZrodel({ cytaty, slowniki, zmien, tytulOkna, wymagane = false }: { cytaty: Cytat[] | undefined; slowniki: Slowniki; zmien: (c: Cytat[] | undefined) => void; tytulOkna: string; wymagane?: boolean }) {
    const [dodawanie, ustawDodawanie] = React.useState(false)
    const [edytowany, ustawEdytowany] = React.useState<number | null>(null)
    const lista = cytaty ?? []
    const ustaw = (l: Cytat[]) => zmien(l.length ? l : undefined)
    return (
        <span className="pn-rzad pn-zrodla">
            {wymagane && !lista.length && <span className="pn-ostrz-tekst pn-maly">bez źródła</span>}
            {lista.map((c, i) => { const o = opisCytatu(c, slowniki.zrodla, slowniki.nazwy); return <button key={i} type="button" className="pn-przypis" onClick={() => ustawEdytowany(i)} title="pokaż i popraw źródło"><span>{o.tytul}{o.dopisek && `, ${o.dopisek}`}</span></button> })}
            <button type="button" className="pn-przypis pn-przypis-nowy" onClick={() => ustawDodawanie(true)}>+ źródło</button>
            {dodawanie && <DodajZrodlo tytul={tytulOkna} slowniki={slowniki} onZamknij={() => ustawDodawanie(false)} dodaj={(c) => ustaw([...lista, c])} />}
            {edytowany !== null && lista[edytowany] && <EdytujZrodlo c={lista[edytowany]} slowniki={slowniki} onZamknij={() => ustawEdytowany(null)}
                zmien={(c) => ustaw(lista.map((x, i) => (i === edytowany ? c : x)))} usun={() => ustaw(lista.filter((_, i) => i !== edytowany))} />}
        </span>
    )
}

type Zakladka = 'archiwum' | 'uzyte' | 'nowe'
const ZAKLADKI: [Zakladka, string][] = [['archiwum', 'z naszego archiwum'], ['uzyte', 'użyte wcześniej'], ['nowe', 'nowe']]

export function DodajZrodlo({ tytul, slowniki, onZamknij, dodaj }: { tytul: string; slowniki: Slowniki; onZamknij: () => void; dodaj: (c: Cytat) => void }) {
    const [zakl, ustawZakl] = React.useState<Zakladka>('archiwum')
    const [q, ustawQ] = React.useState('')
    const [wybrane, ustawWybrane] = React.useState<string | null>(null)
    const [strona, ustawStrone] = React.useState('')
    const [www, ustawWww] = React.useState('')
    const [nowe, ustawNowe] = React.useState({ autor: '', tytul: '', wydawca: '' })
    const [blad, ustawBlad] = React.useState('')
    const id = React.useId()
    const pozycje = React.useMemo(() => {
        const l = zakl === 'archiwum' ? (slowniki.materialy ?? []).map((m) => ({ id: m.id, nazwa: m.nazwa, opis: [m.rodzajNazwa, m.czas].filter(Boolean).join(' · ') }))
            : Object.values(slowniki.zrodla).map((z) => ({ id: z.id, nazwa: nazwaZrodla(z), opis: '' })).sort((a, b) => a.nazwa.localeCompare(b.nazwa, 'pl'))
        return (q.trim() ? l.filter((x) => pasuje(`${x.nazwa} ${x.opis}`, q)) : l)
    }, [zakl, q, slowniki.materialy, slowniki.zrodla])
    const zatwierdz = async (e: React.FormEvent) => {
        e.preventDefault()
        const adres = www.trim() ? adresZPola(www) : null
        if (www.trim() && !adres) { ustawBlad('Adres w internecie jest nieczytelny – wklej go w całości, np. https://szukajwarchiwach.gov.pl/…'); return }
        const dopisek = strona.trim() ? { strona: strona.trim().slice(0, 500) } : {}
        if (zakl === 'nowe') {
            if (!nowe.tytul.trim()) { ustawBlad('Wpisz tytuł albo opis źródła.'); return }
            const r = await wyslij('/api/keystatic/osoby/zrodla', nowe).catch(() => null)
            const z = r?.j.zrodlo as Zrodlo | undefined
            if (!r?.ok || !z) { ustawBlad(r?.j.blad ?? 'Brak połączenia z serwerem.'); return }
            slowniki.noweZrodlo(z)
            dodaj({ zrodlo: z.id, ...dopisek, ...(adres ? { www: adres } : {}) })
        } else {
            if (!wybrane) { ustawBlad(zakl === 'archiwum' ? 'Wybierz materiał z listy.' : 'Wybierz źródło z listy.'); return }
            dodaj(zakl === 'archiwum' ? { www: adresMaterialu(wybrane), ...dopisek } : { zrodlo: wybrane, ...dopisek, ...(adres ? { www: adres } : {}) })
        }
        onZamknij()
    }
    const zmienZakl = (z: Zakladka) => { ustawZakl(z); ustawQ(''); ustawWybrane(null); ustawBlad('') }
    return (
        <Okno otwarte tytul={tytul} onZamknij={onZamknij} stopka={<>
            <button type="button" className="pn-btn" onClick={onZamknij}>anuluj</button>
            <button type="submit" form={`${id}-f`} className="pn-btn pn-btn-gl">dodaj źródło</button>
        </>}>
            <form id={`${id}-f`} className="pn-kol pn-kol-12" onSubmit={zatwierdz}>
                <div className="pn-seg" role="group" aria-label="skąd">{ZAKLADKI.map(([k, n]) => <button key={k} type="button" aria-pressed={zakl === k} onClick={() => zmienZakl(k)}>{n}</button>)}</div>
                {zakl === 'nowe' ? (
                    <>
                        <label className="pn-pole"><span>tytuł albo opis</span><input autoFocus className="pn-in" value={nowe.tytul} onChange={(e) => ustawNowe({ ...nowe, tytul: e.target.value })} /><span className="pn-podp">np. „Dzieje Olszanki”, „Księga urodzeń 1868”, „relacja z 12 maja 2024”</span></label>
                        <div className="pn-formularz pn-formularz-2">
                            <label className="pn-pole"><span>autor</span><input className="pn-in" value={nowe.autor} onChange={(e) => ustawNowe({ ...nowe, autor: e.target.value })} /><span className="pn-podp">kto napisał albo opowiedział</span></label>
                            <label className="pn-pole"><span>wydawca, archiwum, rok</span><input className="pn-in" value={nowe.wydawca} onChange={(e) => ustawNowe({ ...nowe, wydawca: e.target.value })} /><span className="pn-podp">nieobowiązkowo</span></label>
                        </div>
                    </>
                ) : (
                    <>
                        <label className="pn-pole"><span>{zakl === 'archiwum' ? 'szukaj materiału' : 'szukaj źródła'}</span><input key={zakl} autoFocus type="search" className="pn-in pn-in-szukaj" value={q} onChange={(e) => ustawQ(e.target.value)} /></label>
                        <div className="pn-wybierz" role="group" aria-label={zakl === 'archiwum' ? 'materiały' : 'źródła'}>
                            {pozycje.slice(0, 60).map((x) => <button key={x.id} type="button" aria-pressed={wybrane === x.id} onClick={() => ustawWybrane(x.id)}><span>{x.nazwa}</span>{x.opis && <span className="pn-maly">{x.opis}</span>}</button>)}
                            {!pozycje.length && <span className="pn-maly">{zakl === 'archiwum' && !slowniki.materialy ? 'wczytuję…' : 'nic nie pasuje'}</span>}
                        </div>
                        {pozycje.length > 60 && <span className="pn-maly">Pokazuję 60 z {pozycje.length}. Wpisz kilka liter, żeby zawęzić.</span>}
                    </>
                )}
                <div className="pn-formularz pn-formularz-2">
                    <label className="pn-pole"><span>strona, numer aktu</span><input className="pn-in" value={strona} onChange={(e) => ustawStrone(e.target.value)} /></label>
                    {zakl !== 'archiwum' && <label className="pn-pole"><span>adres w internecie</span><input className="pn-in" value={www} onChange={(e) => ustawWww(e.target.value)} placeholder="nieobowiązkowo" /></label>}
                </div>
                {blad && <span className="pn-blad" role="alert">{blad}</span>}
            </form>
        </Okno>
    )
}

function EdytujZrodlo({ c, slowniki, onZamknij, zmien, usun }: { c: Cytat; slowniki: Slowniki; onZamknij: () => void; zmien: (c: Cytat) => void; usun: () => void }) {
    const o = opisCytatu(c, slowniki.zrodla, slowniki.nazwy), z = c.zrodlo ? slowniki.zrodla[c.zrodlo] : undefined, mat = materialCytatu(c)
    const wlasne = !!z && z.id.startsWith(PRZEDROSTEK_ZRODLA)
    const [strona, ustawStrone] = React.useState(c.strona ?? '')
    const [www, ustawWww] = React.useState(mat ? '' : c.www ?? '')
    const [opis, ustawOpis] = React.useState({ tytul: z?.tytul ?? '', autor: z?.autor ?? '', wydawca: z?.wydawca ?? '' })
    const [blad, ustawBlad] = React.useState('')
    const id = React.useId()
    const rekord = adresAncestry(c.apid), link = bezpiecznyAdres(c.www)
    const zatwierdz = async (e: React.FormEvent) => {
        e.preventDefault()
        const adres = mat ? c.www : www.trim() ? (www === c.www ? c.www : adresZPola(www)) : undefined
        if (adres === null) { ustawBlad('Adres w internecie jest nieczytelny – wklej go w całości.'); return }
        if (wlasne && (opis.tytul !== z.tytul || opis.autor !== (z.autor ?? '') || opis.wydawca !== (z.wydawca ?? ''))) {
            const r = await wyslij('/api/keystatic/osoby/zrodla', { id: z.id, ...opis }).catch(() => null)
            if (!r?.ok) { ustawBlad(r?.j.blad ?? 'Brak połączenia z serwerem.'); return }
            slowniki.noweZrodlo(r.j.zrodlo as Zrodlo)
        }
        const { strona: _s, www: _w, ...reszta } = c
        zmien({ ...reszta, ...(strona.trim() ? { strona: strona.trim().slice(0, 500) } : {}), ...(adres ? { www: adres } : {}) })
        onZamknij()
    }
    return (
        <Okno otwarte tytul="źródło" onZamknij={onZamknij} stopka={<>
            <button type="button" className="pn-btn pn-blad" onClick={() => { usun(); onZamknij() }}>usuń stąd</button>
            <button type="button" className="pn-btn" onClick={onZamknij}>anuluj</button>
            <button type="submit" form={`${id}-f`} className="pn-btn pn-btn-gl">gotowe</button>
        </>}>
            <form id={`${id}-f`} className="pn-kol pn-kol-12" onSubmit={zatwierdz}>
                <p className="pn-bez-marginesu"><b>{o.tytul}</b>{mat && <> · <a href={adresMaterialu(mat)} target="_blank" rel="noreferrer">otwórz materiał ↗</a></>}{rekord && <> · <a href={rekord} target="_blank" rel="noreferrer">rekord w Ancestry ↗</a></>}{link && <> · <a href={link} target="_blank" rel="noreferrer">otwórz stronę ↗</a></>}</p>
                {wlasne && (
                    <>
                        <label className="pn-pole"><span>tytuł albo opis</span><input className="pn-in" value={opis.tytul} onChange={(e) => ustawOpis({ ...opis, tytul: e.target.value })} /></label>
                        <div className="pn-formularz pn-formularz-2">
                            <label className="pn-pole"><span>autor</span><input className="pn-in" value={opis.autor} onChange={(e) => ustawOpis({ ...opis, autor: e.target.value })} /></label>
                            <label className="pn-pole"><span>wydawca, archiwum, rok</span><input className="pn-in" value={opis.wydawca} onChange={(e) => ustawOpis({ ...opis, wydawca: e.target.value })} /></label>
                        </div>
                        <span className="pn-maly">Poprawka tytułu, autora i wydawcy zmieni to źródło od razu wszędzie, gdzie jest użyte.</span>
                    </>
                )}
                <div className="pn-formularz pn-formularz-2">
                    <label className="pn-pole"><span>strona, numer aktu</span><input className="pn-in" value={strona} onChange={(e) => ustawStrone(e.target.value)} /></label>
                    {!mat && <label className="pn-pole"><span>adres w internecie</span><input className="pn-in" value={www} onChange={(e) => ustawWww(e.target.value)} /></label>}
                </div>
                {blad && <span className="pn-blad" role="alert">{blad}</span>}
            </form>
        </Okno>
    )
}
