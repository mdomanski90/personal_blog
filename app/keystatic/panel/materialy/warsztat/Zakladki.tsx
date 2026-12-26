'use client'
// Warsztat (25.12, decyzje 1 i 2): pięć zakładek ekranu materiału – dane, tekst, objaśnienia, powiązania, źródło i prawa.
import * as React from 'react'
import dynamic from 'next/dynamic'
import { ChevronRight } from 'lucide-react'
import { czyPoprawnaEdtf, formatujEdtf } from '@/lib/edtf'
import { RODZAJE_MATERIALOW } from '@/lib/materialy'
import { JEZYKI, RODZAJE_OBJASNIEN, type RodzajObjasnienia } from '@/lib/objasnienia-widok'
import { brakiPraw, NOWY_PLIK, podpisZrodla, tekstStrony, wstawZnacznik, zmienTekstStrony, type EdytowanyMaterial, type ObjasnienieEdycji, type PolaMaterialu, type PunktMapy } from '@/lib/panel/material-model'
import type { UzycieMaterialu } from '@/lib/panel/uzyty-w'

const OpisMarkdoc = dynamic(() => import('./OpisMarkdoc'), { ssr: false, loading: () => <span className="pn-maly">wczytuję edytor…</span> })

/** `nr` – numer katalogowy osoby („OS-…”): dawniej wpisywany zamiast identyfikatora */
/** `szukaj` – tekst tylko do wyszukiwania (np. nazwisko z drzewa, gdy pokazane jest nazwisko po mężu) */
export type Cel = { id: string; nazwa: string; rodzaj: string; dopisek?: string; nr?: string; szukaj?: string }
export type Zmien = (f: (d: EdytowanyMaterial) => EdytowanyMaterial, pole?: string) => void
type Wsp = { id: string; dane: EdytowanyMaterial; zmien: Zmien }

export const RODZAJE_CELOW: Record<string, string> = { osoba: 'osoba', miejsce: 'miejsce', obiekt: 'obiekt', temat: 'leksykon', zbior: 'zbiór', parafia: 'parafia, urząd', wpis: 'wpis', material: 'materiał', haslo: 'słownik' }
/** Gdzie trafia powiązanie materiału z daną pozycją. */
const POLE_CELU: Record<string, keyof PolaMaterialu> = { osoba: 'peopleIds', miejsce: 'spatial', obiekt: 'relation', temat: 'subject', zbior: 'collections', parafia: 'institutions' }
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l')

const zmienPole = (zmien: Zmien, zm: Partial<PolaMaterialu>) => zmien((d) => ({ ...d, pola: { ...d.pola, ...zm } }), Object.keys(zm).join())

function Tekstowe({ etykieta, wartosc, zmien, podpowiedz, klasa = '', wiersze, placeholder, blad }: { etykieta: string; wartosc: string; zmien: (v: string) => void; podpowiedz?: React.ReactNode; klasa?: string; wiersze?: number; placeholder?: string; blad?: boolean }) {
    const id = React.useId()
    const wsp = { className: 'pn-in', value: wartosc, placeholder, 'aria-describedby': podpowiedz ? id : undefined, 'aria-invalid': blad || undefined, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => zmien(e.target.value) }
    return <label className={`pn-pole ${klasa}`.trim()}><span>{etykieta}</span>{wiersze ? <textarea rows={wiersze} {...wsp} /> : <input {...wsp} />}{podpowiedz && <span id={id} className={blad ? 'pn-podp pn-blad' : 'pn-podp'}>{podpowiedz}</span>}</label>
}

/** Wybrane pozycje jako pastylki i pole szukania z listą podpowiedzi (strzałki, Enter, Esc). */
export function Powiazane({ etykieta, wybrane, cele, dodaj, usun, placeholder = 'pisz, a podpowiem', ukryjWybrane = false, rodzajWOpisie = false }: {
    etykieta: string; wybrane: string[]; cele: Cel[]; dodaj: (c: Cel) => void; usun: (id: string) => void; placeholder?: string; ukryjWybrane?: boolean; rodzajWOpisie?: boolean
}) {
    const [q, ustawQ] = React.useState('')
    const [nr, ustawNr] = React.useState(0)
    const id = React.useId()
    const nazwy = React.useMemo(() => new Map(cele.map((c) => [c.id, c])), [cele])
    const wyniki = React.useMemo(() => {
        const s = norm(q).split(/\s+/).filter(Boolean)
        return s.length && q.trim().length > 1 ? cele.filter((c) => !wybrane.includes(c.id) && s.every((x) => norm(`${c.nazwa} ${c.dopisek ?? ''} ${c.szukaj ?? ''}`).includes(x))).slice(0, 12) : []
    }, [q, cele, wybrane])
    const wybierz = (c: Cel) => { dodaj(c); ustawQ(''); ustawNr(0) }
    const klawisz = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown' && wyniki.length) { e.preventDefault(); ustawNr((n) => (n + 1) % wyniki.length) }
        else if (e.key === 'ArrowUp' && wyniki.length) { e.preventDefault(); ustawNr((n) => (n - 1 + wyniki.length) % wyniki.length) }
        else if (e.key === 'Enter' && wyniki[nr]) { e.preventDefault(); wybierz(wyniki[nr]) }
        else if (e.key === 'Escape' && q) { e.preventDefault(); ustawQ('') }
    }
    return (
        <div className="pn-pole wa-powiazane">
            <span id={`${id}-e`}>{etykieta}</span>
            {!ukryjWybrane && wybrane.length > 0 && <Pastylki wybrane={wybrane} nazwy={nazwy} usun={usun} />}
            <div className="wa-szukanie">
                <input className="pn-in pn-in-szukaj" role="combobox" aria-expanded={wyniki.length > 0} aria-controls={`${id}-l`} aria-autocomplete="list" aria-activedescendant={wyniki[nr] ? `${id}-${nr}` : undefined} aria-labelledby={`${id}-e`}
                    value={q} placeholder={placeholder} onChange={(e) => { ustawQ(e.target.value); ustawNr(0) }} onKeyDown={klawisz} onBlur={() => window.setTimeout(() => ustawQ(''), 200)} />
                {q.trim().length > 1 && (
                    <ul id={`${id}-l`} role="listbox" aria-labelledby={`${id}-e`} className="wa-podpowiedzi">
                        {wyniki.map((c, i) => <li key={`${c.rodzaj}:${c.id}`} id={`${id}-${i}`} role="option" aria-selected={i === nr} onPointerDown={(e) => { e.preventDefault(); wybierz(c) }}><span>{c.nazwa}</span><span className="pn-maly">{[rodzajWOpisie ? RODZAJE_CELOW[c.rodzaj] ?? c.rodzaj : '', c.dopisek].filter(Boolean).join(' · ')}</span></li>)}
                        {!wyniki.length && <li role="option" aria-selected={false} aria-disabled="true" className="pn-maly">nic nie pasuje</li>}
                    </ul>
                )}
            </div>
        </div>
    )
}
export function Pastylki({ wybrane, nazwy, usun }: { wybrane: string[]; nazwy: Map<string, Cel>; usun: (id: string) => void }) {
    return <span className="wa-pastylki">{wybrane.map((x) => { const c = nazwy.get(x); return <span key={x} className="wa-pastylka"><span>{c?.nazwa ?? x}</span>{c?.dopisek && <span className="pn-maly">{c.dopisek}</span>}{!c && <span className="pn-maly">nie znaleziono</span>}<button type="button" aria-label={`usuń: ${c?.nazwa ?? x}`} onClick={() => usun(x)}>×</button></span> })}</span>
}

const Wiecej = ({ tytul, opis, children, otwarte }: { tytul: string; opis: string; children: React.ReactNode; otwarte?: boolean }) => (
    <details className="wa-wiecej" open={otwarte}><summary><span>{tytul} <small>· {opis}</small></span><ChevronRight aria-hidden /></summary><div className="wa-wiecej-tresc">{children}</div></details>
)

// ---------- dane ----------
export function ZakladkaDane({ id, dane, zmien, cele, wgrajPlik, wysylanie }: Wsp & { cele: Cel[]; wgrajPlik: (f: File) => void; wysylanie: string }) {
    const p = dane.pola, ustaw = (zm: Partial<PolaMaterialu>) => zmienPole(zmien, zm)
    const dataOk = !p.temporal || czyPoprawnaEdtf(p.temporal)
    return (
        <>
            <div className="wa-pola">
                <Tekstowe etykieta="tytuł" klasa="wa-cala" wartosc={p.title} zmien={(title) => ustaw({ title })} blad={!p.title.trim()} podpowiedz={p.title.trim() ? undefined : 'Tytuł jest potrzebny, żeby zapisać.'} />
                <label className="pn-pole"><span>rodzaj</span><select className="pn-in" value={p.type} onChange={(e) => ustaw({ type: e.target.value })}>{Object.entries(RODZAJE_MATERIALOW).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
                <Tekstowe etykieta="data powstania" wartosc={p.temporal} zmien={(v) => ustaw({ temporal: v.trim() })} blad={!dataOk} podpowiedz={!dataOk ? 'Nieczytelna data. Np. 1868-03-10, 1868-03, 1868, 1868?, 1868~, 1860-1870' : p.temporal ? `na stronie: ${formatujEdtf(p.temporal)}` : 'np. 1868-03-10 albo 1868 · „?” niepewna, „~” około'} />
                <Powiazane etykieta="miejsca" wybrane={p.spatial} cele={cele.filter((c) => c.rodzaj === 'miejsce')} dodaj={(c) => ustaw({ spatial: [...p.spatial, c.id] })} usun={(x) => ustaw({ spatial: p.spatial.filter((y) => y !== x) })} placeholder="dodaj miejsce" />
                <label className="pn-pole"><span>kto może zobaczyć</span><select className="pn-in" value={p.visibility} onChange={(e) => ustaw({ visibility: e.target.value })}><option value="publiczne">wszyscy</option><option value="bliscy">bliscy (po zalogowaniu)</option><option value="ja">tylko ja</option></select></label>
                <Tekstowe etykieta="przekazał(a)" klasa="wa-cala" wartosc={p.provenance} zmien={(provenance) => ustaw({ provenance })} placeholder="np. Anna Nowak, zbiory rodzinne" />
                <div className="wa-cala"><OpisMarkdoc id={id} tresc={dane.tresc} obrazy={dane.obrazy} zmien={(tresc, obrazy) => zmien((d) => ({ ...d, tresc, obrazy }), 'opis')} /></div>
            </div>
            <Wiecej tytul="więcej ustawień" opis="język, plik PDF albo nagranie, miniatura, strona główna, notatka">
                <div className="wa-pola">
                    <Tekstowe etykieta="język" wartosc={p.language} zmien={(language) => ustaw({ language })} podpowiedz="np. polski, łacina, rosyjski" />
                    <label className="pn-pole"><span>kadr miniatury</span><select className="pn-in" value={p.focus} onChange={(e) => ustaw({ focus: e.target.value })}>{[['srodek', 'środek'], ['gora', 'góra'], ['dol', 'dół'], ['lewa', 'lewa'], ['prawa', 'prawa']].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select><span className="pn-podp">co zostaje, gdy miniatura przycina zdjęcie</span></label>
                    <label className="pn-pole"><span>dodano</span><input type="date" className="pn-in" value={p.dateSubmitted ?? ''} onChange={(e) => ustaw({ dateSubmitted: e.target.value || null })} /></label>
                    <Tekstowe etykieta="zgłosił(a)" wartosc={p.reportedBy} zmien={(reportedBy) => ustaw({ reportedBy })} blad={p.reportedBy.includes('@')} podpowiedz={p.reportedBy.includes('@') ? 'Bez adresu e-mail – sam podpis.' : 'podpis za zgodą, bez e-maila'} />
                    <div className="pn-pole wa-cala"><span>plik PDF, nagranie albo film</span>
                        <span className="pn-rzad">{dane.plik ? dane.plik.startsWith(NOWY_PLIK) ? <span>nowy plik wgrany, trafi na stronę po „zapisz”</span> : <a href={dane.plik} target="_blank" rel="noreferrer">{dane.plik.split('/').pop()} ↗</a> : <span className="pn-maly">brak – materiał ma same strony skanów</span>}
                            <label className="pn-btn pn-btn-maly">{wysylanie ? 'wysyłam…' : dane.plik ? 'zastąp innym' : 'dodaj plik'}<input type="file" className="wa-plik" aria-label="plik PDF, nagranie albo film" accept=".pdf,.mp3,.m4a,.ogg,.opus,.wav,.flac,.mp4,.webm,.mov" disabled={!!wysylanie} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) wgrajPlik(f) }} /></label></span></div>
                    <label className="pn-wybor wa-cala"><input type="checkbox" checked={p.onHomepage} onChange={(e) => ustaw({ onHomepage: e.target.checked })} /> zapowiedź na stronie głównej wśród ostatnio dodanych</label>
                    <label className="pn-wybor wa-cala"><input type="checkbox" checked={p.contributeHide} onChange={(e) => ustaw({ contributeHide: e.target.checked })} /> nie pokazuj braków w „współtwórz”</label>
                    <Tekstowe etykieta="notatka robocza" klasa="wa-cala" wiersze={3} wartosc={p.note} zmien={(note) => ustaw({ note })} podpowiedz="widać ją tylko w panelu" />
                </div>
            </Wiecej>
        </>
    )
}

// ---------- tekst strony ----------
const KLUCZ_AUTORA = 'pn-objasnienia-opracowal', KLUCZ_UKLADU = 'wa-tekst-obok'
export const autorOpracowania = (domyslny: string) => { try { return localStorage.getItem(KLUCZ_AUTORA) || domyslny } catch { return domyslny } }
export const noweId = () => `o-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

export function ZakladkaTekst({ dane, zmien, strona, ustawStrone, opracowal }: Wsp & { strona: number; ustawStrone: (i: number) => void; opracowal: string }) {
    const [obok, ustawObok] = React.useState(() => { try { return localStorage.getItem(KLUCZ_UKLADU) === '1' } catch { return false } })
    const poleOdczytu = React.useRef<HTMLTextAreaElement>(null)
    const plik = dane.strony[strona]?.id
    if (!plik) return <div className="pn-info">Najpierw dodaj strony skanu po lewej. Tekst wpisuje się osobno dla każdej strony.</div>
    const odczyt = tekstStrony(dane.objasnienia, plik, 'odczyt'), tlum = tekstStrony(dane.objasnienia, plik, 'tlumaczenie')
    // język podpowiadamy z sąsiednich stron albo z pola „język”
    const jezykDomyslny = dane.objasnienia.find((o) => o.rodzaj === 'odczyt' && o.jezyki?.length)?.jezyki?.[0] ?? Object.entries(JEZYKI).find(([, n]) => n === dane.pola.language.trim().toLowerCase())?.[0] ?? 'pl'
    const jezyk = odczyt?.jezyki?.[0] ?? jezykDomyslny
    const wpisz = (rodzaj: 'odczyt' | 'tlumaczenie', tekst: string) => zmien((d) => ({ ...d, objasnienia: zmienTekstStrony(d.objasnienia, plik, rodzaj, tekstStrony(d.objasnienia, plik, rodzaj) ? { tekst } : { tekst, jezyki: [rodzaj === 'odczyt' ? jezyk : 'pl'] }, { id: noweId(), opracowal: autorOpracowania(opracowal) }) }), `tekst-${rodzaj}-${plik}`)
    const znacznik = (z: 'nieczytelne' | 'niepewne') => {
        const t = poleOdczytu.current; if (!t) return
        const w = wstawZnacznik(t.value, t.selectionStart, t.selectionEnd, z)
        wpisz('odczyt', w.tekst)
        window.requestAnimationFrame(() => { t.focus(); t.setSelectionRange(w.kursor, w.kursor) })
    }
    const zTekstem = dane.strony.filter((s) => tekstStrony(dane.objasnienia, s.id, 'odczyt')).length
    return (
        <>
            <div className={`wa-teksty${obok ? ' wa-obok' : ''}`}>
                <div className="wa-tekst-pole">
                    <div className="wa-glowa"><h2 id="wa-odczyt-t">strona {strona + 1} – odczyt</h2>
                        <span className="pn-rzad">
                            <select className="pn-in wa-jezyk" aria-label="język odczytu" value={jezyk} disabled={!odczyt} title={odczyt ? undefined : 'wybierzesz po wpisaniu tekstu'} onChange={(e) => zmien((d) => ({ ...d, objasnienia: zmienTekstStrony(d.objasnienia, plik, 'odczyt', { jezyki: [e.target.value] }, { id: '', opracowal: '' }) }))}>{Object.entries(JEZYKI).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
                            <button type="button" className="pn-btn pn-btn-maly" title="wstawia […] w miejscu kursora" onClick={() => znacznik('nieczytelne')}>[…] nieczytelne</button>
                            <button type="button" className="pn-btn pn-btn-maly" title="dopisuje [?] po zaznaczonym wyrazie" onClick={() => znacznik('niepewne')}>[?] niepewne</button>
                        </span></div>
                    <textarea ref={poleOdczytu} className="pn-in wa-tekst" aria-labelledby="wa-odczyt-t" lang={jezyk} value={odczyt?.tekst ?? ''} placeholder="Przepisz tekst ze skanu, z zachowaniem pisowni." onChange={(e) => wpisz('odczyt', e.target.value)} />
                </div>
                <div className="wa-tekst-pole">
                    <div className="wa-glowa"><h2 id="wa-tlum-t">tłumaczenie na polski</h2>
                        <span className="pn-seg wa-tylko-duzy" role="group" aria-label="układ">{[[false, 'pod spodem'], [true, 'obok siebie']].map(([v, n]) => <button key={String(n)} type="button" aria-pressed={obok === v} onClick={() => { ustawObok(v as boolean); try { localStorage.setItem(KLUCZ_UKLADU, v ? '1' : '0') } catch { /* bez pamięci */ } }}>{n}</button>)}</span></div>
                    <textarea className="pn-in wa-tekst" aria-labelledby="wa-tlum-t" value={tlum?.tekst ?? ''} placeholder={jezyk === 'pl' ? 'Niepotrzebne, jeśli dokument jest po polsku.' : ''} onChange={(e) => wpisz('tlumaczenie', e.target.value)} />
                </div>
            </div>
            <div className="wa-glowa"><span className="pn-maly">odczytane strony: {zTekstem} z {dane.strony.length} · widać je w karcie, wyszukiwarce i na wydruku</span>
                {strona < dane.strony.length - 1 && <button type="button" className="pn-btn" onClick={() => { ustawStrone(strona + 1); poleOdczytu.current?.focus() }}>strona {strona + 2} <ChevronRight aria-hidden /></button>}</div>
            {dane.pola.transcription && (
                <Wiecej tytul="dawna transkrypcja całości" opis="wpisana wcześniej jednym tekstem; możesz ją przenieść na strony">
                    <Tekstowe etykieta="tekst" wiersze={10} wartosc={dane.pola.transcription} zmien={(transcription) => zmienPole(zmien, { transcription })} podpowiedz="Przenieś fragmenty do odczytu stron i skasuj stąd, kiedy skończysz. Do tego czasu nic nie znika." />
                </Wiecej>
            )}
        </>
    )
}

// ---------- objaśnienia ----------
export function ZakladkaObjasnienia({ dane, zmien, strona, naStronie, wybrane, wybierz, cele, podstawy }: Wsp & {
    strona: number; naStronie: ObjasnienieEdycji[]; wybrane: string | null; wybierz: (id: string | null) => void; cele: Cel[]; podstawy: Record<string, { slug: string; tytul: string; element: string }[]>
}) {
    const o = naStronie.find((x) => x.id === wybrane) ?? null
    const ustaw = (zm: Partial<ObjasnienieEdycji>) => o && zmien((d) => ({ ...d, objasnienia: d.objasnienia.map((x) => (x.id === o.id ? oczysc({ ...x, ...zm }) : x)) }), `obj-${o.id}-${Object.keys(zm).join()}`)
    const para = o ? naStronie.find((x) => x.id !== o.id && ((o.rodzaj === 'odczyt' && x.rodzaj === 'tlumaczenie') || (o.rodzaj === 'tlumaczenie' && x.rodzaj === 'odczyt')) && x.x === o.x && x.y === o.y && x.w === o.w && x.h === o.h) : undefined
    if (!dane.strony.length) return <div className="pn-info">Najpierw dodaj strony skanu po lewej. Objaśnienia zaznacza się na skanie.</div>
    const dodajPare = () => {
        if (!o) return
        const { weryfikacja: _w, jezyki: _j, ...r } = o
        const n: ObjasnienieEdycji = { ...r, id: noweId(), rodzaj: o.rodzaj === 'odczyt' ? 'tlumaczenie' : 'odczyt', tekst: '', ...(o.rodzaj === 'odczyt' ? { jezyki: ['pl'] } : {}), powiazania: [...o.powiazania] }
        zmien((d) => ({ ...d, objasnienia: [...d.objasnienia, n] })); wybierz(n.id)
    }
    return (
        <>
            <div className="wa-glowa"><h2>na stronie {strona + 1}</h2><span className="pn-maly">{naStronie.length ? '„+ zaznacz fragment” nad skanem dodaje kolejne' : ''}</span></div>
            {naStronie.length ? (
                <div className="wa-lista">
                    {naStronie.map((x, i) => <button key={x.id} type="button" aria-current={x.id === wybrane} onClick={() => wybierz(x.id)}><b className="wa-nr">{i + 1}</b><span className="wa-lista-t">{x.tekst || <i>bez tekstu</i>}</span><span className="pn-tag">{RODZAJE_OBJASNIEN[x.rodzaj].nazwa}</span></button>)}
                </div>
            ) : <div className="pn-info">Nie ma tu jeszcze objaśnień. Kliknij „+ zaznacz fragment” nad skanem i zaznacz nazwisko, pieczęć albo skrót.</div>}
            {o && (
                <>
                    <div className="wa-glowa"><h2>objaśnienie {naStronie.indexOf(o) + 1}</h2>
                        <span className="pn-seg" role="group" aria-label="rodzaj">{(Object.keys(RODZAJE_OBJASNIEN) as RodzajObjasnienia[]).map((r) => <button key={r} type="button" aria-pressed={o.rodzaj === r} onClick={() => ustaw({ rodzaj: r, ...(r === 'tlumaczenie' && !o.jezyki?.length ? { jezyki: ['pl'] } : {}) })}>{RODZAJE_OBJASNIEN[r].nazwa}</button>)}</span></div>
                    <Tekstowe key={o.id} etykieta={RODZAJE_OBJASNIEN[o.rodzaj].nazwa} wiersze={3} wartosc={o.tekst} zmien={(tekst) => ustaw({ tekst })} podpowiedz={RODZAJE_OBJASNIEN[o.rodzaj].opis} />
                    <span className="pn-rzad">
                        {para ? <button type="button" className="pn-btn pn-btn-maly" onClick={() => wybierz(para.id)}>pokaż {RODZAJE_OBJASNIEN[para.rodzaj].nazwa} tego fragmentu</button>
                            : (o.rodzaj === 'odczyt' || o.rodzaj === 'tlumaczenie') && <button type="button" className="pn-btn pn-btn-maly" onClick={dodajPare}>+ {o.rodzaj === 'odczyt' ? 'tłumaczenie' : 'odczyt'} tego fragmentu</button>}
                        <button type="button" className="pn-btn pn-btn-maly pn-blad" onClick={() => { zmien((d) => ({ ...d, objasnienia: d.objasnienia.filter((x) => x.id !== o.id) })); wybierz(null) }}>usuń objaśnienie</button>
                    </span>
                    <Powiazane etykieta="dotyczy" wybrane={o.powiazania} cele={cele.filter((c) => c.rodzaj !== 'zbior' && c.rodzaj !== 'parafia')} rodzajWOpisie dodaj={(c) => ustaw({ powiazania: [...o.powiazania, c.id] })} usun={(x) => ustaw({ powiazania: o.powiazania.filter((y) => y !== x) })} placeholder="dodaj osobę, miejsce, obiekt" />
                    {(podstawy[o.id]?.length ?? 0) > 0 && <span className="pn-maly">Podstawa elementów planu: {podstawy[o.id].map((u, i) => <React.Fragment key={i}>{i > 0 && ' · '}<a href={`/keystatic/plany/${u.slug}`}>{u.tytul} – {u.element}</a></React.Fragment>)}</span>}
                    <Wiecej tytul="więcej" opis="języki, opracował(a), weryfikacja, widoczność">
                        <div className="wa-pola">
                            <div className="pn-pole wa-cala"><span>języki</span><span className="pn-seg pn-seg-zawijany" role="group" aria-label="języki">{Object.entries(JEZYKI).map(([k, n]) => { const jest = !!o.jezyki?.includes(k); return <button key={k} type="button" aria-pressed={jest} onClick={() => ustaw({ jezyki: jest ? o.jezyki!.filter((x) => x !== k) : [...(o.jezyki ?? []), k] })}>{n}</button> })}</span></div>
                            <Tekstowe etykieta="opracował(a)" wartosc={o.opracowal} zmien={(opracowal) => { ustaw({ opracowal }); try { localStorage.setItem(KLUCZ_AUTORA, opracowal) } catch { /* bez pamięci */ } }} />
                            <label className="pn-pole"><span>kto może zobaczyć</span><select className="pn-in" value={o.widocznosc} onChange={(e) => ustaw({ widocznosc: e.target.value as ObjasnienieEdycji['widocznosc'] })}><option value="publiczne">wszyscy</option><option value="bliscy">bliscy (po zalogowaniu)</option><option value="ja">tylko ja</option></select></label>
                            <Tekstowe etykieta="weryfikacja w źródłach" klasa="wa-cala" wiersze={3} wartosc={o.weryfikacja ?? ''} zmien={(weryfikacja) => ustaw({ weryfikacja })} podpowiedz="skąd wiadomo, co potwierdza, co niepewne" />
                        </div>
                    </Wiecej>
                </>
            )}
        </>
    )
}
/** Puste pola nieobowiązkowe znikają – jak w pliku na serwerze. */
function oczysc(o: ObjasnienieEdycji): ObjasnienieEdycji {
    const n = { ...o }
    if (!n.jezyki?.length) delete n.jezyki
    if (!n.weryfikacja) delete n.weryfikacja
    return n
}

// ---------- powiązania ----------
export function ZakladkaPowiazania({ dane, zmien, cele, uzycia }: Wsp & { cele: Cel[]; uzycia: UzycieMaterialu[] }) {
    const p = dane.pola
    const dostepne = React.useMemo(() => cele.filter((c) => c.rodzaj in POLE_CELU), [cele])
    const nazwy = (rodzaj: string) => new Map(dostepne.filter((c) => c.rodzaj === rodzaj).flatMap((c) => [...(c.nr ? [[c.nr, c] as const] : []), [c.id, c] as const]))
    const lista = (pole: keyof PolaMaterialu) => p[pole] as string[]
    const wybrane = Object.entries(POLE_CELU).flatMap(([, pole]) => lista(pole))
    const ustaw = (pole: keyof PolaMaterialu, l: string[]) => zmien((d) => ({ ...d, pola: { ...d.pola, [pole]: l } }))
    return (
        <>
            <Powiazane etykieta="dodaj powiązanie" wybrane={wybrane} ukryjWybrane rodzajWOpisie cele={dostepne} placeholder="osoba, miejsce, obiekt, leksykon, zbiór, parafia – pisz, a podpowiem"
                dodaj={(c) => { const pole = POLE_CELU[c.rodzaj]; if (!lista(pole).includes(c.id)) ustaw(pole, [...lista(pole), c.id]) }} usun={() => {}} />
            {([['osoba', 'osoby'], ['miejsce', 'miejsca'], ['obiekt', 'obiekty'], ['temat', 'leksykon'], ['zbior', 'zbiory'], ['parafia', 'parafie i urzędy']] as const).filter(([r]) => lista(POLE_CELU[r]).length).map(([r, n]) => (
                <div key={r} className="pn-pole"><span>{n}</span><Pastylki wybrane={lista(POLE_CELU[r])} nazwy={nazwy(r)} usun={(x) => ustaw(POLE_CELU[r], lista(POLE_CELU[r]).filter((y) => y !== x))} /></div>
            ))}
            {!wybrane.length && <span className="pn-maly">Materiał nie jest jeszcze z niczym powiązany. Zacznij od osób i miejsc, których dotyczy.</span>}
            <Wiecej tytul="punkty na mapie spoza okolicy" opis={String(p.mapPoints.length)} otwarte={p.mapPoints.length > 0}>
                <PunktyMapy punkty={p.mapPoints} zmien={(mapPoints) => zmien((d) => ({ ...d, pola: { ...d.pola, mapPoints } }), 'mapPoints')} />
            </Wiecej>
            <div className="pn-pole"><span>użyty w</span>
                {uzycia.length ? <ul className="pn-uzyty-lista">{uzycia.map((u) => <li key={u.adres}>{u.edycja ? <a href={u.edycja}>{u.nazwa}</a> : u.nazwa}<span className="pn-maly">{RODZAJE_CELOW[u.rodzaj] ?? u.rodzaj}</span></li>)}</ul> : <span className="pn-maly">Żaden tekst jeszcze do niego nie odsyła.</span>}</div>
        </>
    )
}
function PunktyMapy({ punkty, zmien }: { punkty: PunktMapy[]; zmien: (p: PunktMapy[]) => void }) {
    const ustaw = (i: number, zm: Partial<PunktMapy>) => zmien(punkty.map((x, j) => (j === i ? { ...x, ...zm } : x)))
    return (
        <>
            <span className="pn-maly">Np. gdzie powstała fotografia albo skąd wysłano list, gdy tej miejscowości nie ma w „miejscach”.</span>
            {punkty.map((x, i) => {
                const zle = !/^-?\d{1,2}(\.\d+)?,\s*-?\d{1,3}(\.\d+)?$/.test(x.coordinates)
                return (
                    <fieldset key={i} className="pn-ramka wa-pola"><legend className="pn-ukryte">punkt {i + 1}</legend>
                        <Tekstowe etykieta="nazwa" wartosc={x.name} zmien={(name) => ustaw(i, { name })} />
                        <Tekstowe etykieta="współrzędne" wartosc={x.coordinates} zmien={(coordinates) => ustaw(i, { coordinates })} blad={!!x.coordinates && zle} podpowiedz="np. 51.5236, 32.4955 (skopiuj z mapy)" />
                        <label className="pn-pole"><span>rodzaj</span><select className="pn-in" value={x.type} onChange={(e) => ustaw(i, { type: e.target.value })}><option value="wies">wieś</option><option value="miasto">miasto</option><option value="inne">inne</option></select></label>
                        <label className="pn-wybor"><input type="checkbox" checked={x.approximate} onChange={(e) => ustaw(i, { approximate: e.target.checked })} /> położenie przybliżone</label>
                        <Tekstowe etykieta="opis" klasa="wa-cala" wartosc={x.description} zmien={(description) => ustaw(i, { description })} />
                        <button type="button" className="pn-btn pn-btn-maly pn-blad pn-samo" onClick={() => zmien(punkty.filter((_, j) => j !== i))}>usuń punkt</button>
                    </fieldset>
                )
            })}
            <button type="button" className="pn-btn pn-btn-maly pn-samo" onClick={() => zmien([...punkty, { name: '', description: '', type: 'wies', coordinates: '', approximate: false }])}>+ punkt</button>
        </>
    )
}

// ---------- źródło i prawa ----------
const PRAWA = ['domena publiczna', 'CC BY 4.0', 'za zgodą rodziny']
export function ZakladkaPrawa({ dane, zmien }: Wsp) {
    const p = dane.pola, ustaw = (zm: Partial<PolaMaterialu>) => zmienPole(zmien, zm), braki = brakiPraw(p)
    const [wlasny, ustawWlasny] = React.useState(!!p.credit.trim())
    return (
        <>
            {braki.includes('pochodzenie') && <div className="pn-ostrz"><span>Nie wiadomo, skąd jest materiał. Wpisz archiwum, właściciela albo pochodzenie.</span></div>}
            <div className="wa-pola">
                <Tekstowe etykieta="archiwum albo właściciel" wartosc={p.repository} zmien={(repository) => ustaw({ repository })} podpowiedz="gdzie jest oryginał" />
                <Tekstowe etykieta="sygnatura" wartosc={p.identifier} zmien={(identifier) => ustaw({ identifier })} podpowiedz="np. 62/0/1/14, akt nr 14" />
                <Tekstowe etykieta="autor, wytwórca" wartosc={p.creator} zmien={(creator) => ustaw({ creator })} podpowiedz="fotograf, parafia, urząd, osoba nagrywana" />
                <Tekstowe etykieta="opracował(a)" wartosc={p.contributor} zmien={(contributor) => ustaw({ contributor })} podpowiedz="puste – redakcja" />
                <div className="pn-pole wa-cala">
                    <Tekstowe etykieta="prawa" wartosc={p.rights} zmien={(rights) => ustaw({ rights })} />
                    <span className="pn-rzad">{braki.includes('prawa') && <span className="wa-brak-tekst">brakuje, wybierz albo wpisz:</span>}{PRAWA.map((x) => <button key={x} type="button" className="pn-btn pn-btn-maly" aria-pressed={p.rights === x} onClick={() => ustaw({ rights: x })}>{x}</button>)}</span>
                </div>
                <Tekstowe etykieta="pochodzenie" klasa="wa-cala" wiersze={2} wartosc={p.source} zmien={(source) => ustaw({ source })} podpowiedz="archiwum i zespół, zbiory rodzinne, od kogo otrzymane" />
                <div className="pn-pole wa-cala"><span>pod skanem czytelnik zobaczy</span>
                    <span className="pn-ramka wa-podpis">{podpisZrodla(p) || <span className="pn-maly">(nic – uzupełnij archiwum, sygnaturę albo prawa)</span>}</span>
                    {wlasny ? <Tekstowe etykieta="własny podpis" wartosc={p.credit} zmien={(credit) => ustaw({ credit })} podpowiedz="puste – podpis składa się sam z archiwum, sygnatury i praw" />
                        : <span className="pn-maly">Składa się sam z archiwum, sygnatury i praw. <button type="button" className="pn-link-btn" onClick={() => ustawWlasny(true)}>wpisz własny podpis</button></span>}</div>
                <div className="pn-pole wa-cala"><span>źródła opisu</span>
                    {p.sources.map((s, i) => <span key={i} className="wa-zrodlo"><textarea className="pn-in" rows={2} value={s} aria-label={`źródło ${i + 1}`} onChange={(e) => zmien((d) => ({ ...d, pola: { ...d.pola, sources: d.pola.sources.map((x, j) => (j === i ? e.target.value : x)) } }), `sources-${i}`)} /><button type="button" className="pn-btn pn-btn-maly" aria-label={`usuń źródło ${i + 1}`} onClick={() => ustaw({ sources: p.sources.filter((_, j) => j !== i) })}>×</button></span>)}
                    <button type="button" className="pn-btn pn-btn-maly pn-samo" onClick={() => ustaw({ sources: [...p.sources, ''] })}>+ źródło</button>
                    <span className="pn-podp">publikacja z autorem, rokiem i stroną; relacja; każde osobno</span></div>
            </div>
        </>
    )
}
