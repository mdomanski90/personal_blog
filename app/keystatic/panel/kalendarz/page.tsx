'use client'
// Kalendarz rocznic dla domowego tabletu (Home Assistant): rodzaje, zakres osób, żyjący zaznaczani ręcznie, podgląd i dwa tajne adresy.
// Podgląd liczy się dla ustawień z formularza, także niezapisanych; kalendarz na tablecie zmienia dopiero „zapisz”.
import * as React from 'react'
import type { OsobaKalendarza, Podglad, UstawieniaPanelu } from '@/lib/kalendarz/panel'
import { KALENDARZE, KLUCZE_RODZAJOW, MAKS_POKOLEN_ZAKRESU, RODZAJE_ROCZNIC, type Kalendarz, type TrybZakresu, type Zakres } from '@/lib/kalendarz/ustawienia'
import { odmiana as forma } from '@/lib/tekst'
import { Pastylki, Powiazane, type Cel } from '../materialy/warsztat/Zakladki'
import { Okno } from '../okno'
import { kiedy, useDane } from '../wspolne'
import { nowiWKregach, odznacz, przelaczKrag, przelaczMalzonkow, zaznacz, type Zaznaczenie } from '@/lib/kalendarz/kregi'
import { Kregi } from './Kregi'
import { Przeglad } from './Przeglad'

const API = '/api/keystatic/panel/kalendarz'
const TRYBY: [TrybZakresu, string][] = [['cale', 'całe drzewo'], ['krewni', 'moi krewni'], ['kregi', 'wybrane kręgi'], ['galaz', 'jedna gałąź']]
const KALENDARZY = Object.keys(KALENDARZE) as Kalendarz[]

type Szkic = Omit<UstawieniaPanelu, 'wersja' | 'adresy' | 'wstrzymane'> & { potwierdzone: string[] }
type Odpowiedz = { ustawienia: UstawieniaPanelu; haslo?: string; uzytkownik?: string; blad?: string }
const zUstawien = ({ rodzaje, osoba, zakres, zyjacy, dodane, wylaczone, pominiete, kregiZyjacych }: UstawieniaPanelu): Szkic => ({ rodzaje, osoba, zakres, zyjacy, dodane, wylaczone, pominiete, kregiZyjacych, potwierdzone: [] })

async function post<T>(body: unknown): Promise<{ ok: boolean; dane: T & { blad?: string } }> {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    if (!r) return { ok: false, dane: { blad: 'Brak połączenia z serwerem.' } as T & { blad?: string } }
    return { ok: r.ok, dane: await r.json().catch(() => ({ blad: `Błąd serwera ${r.status}` })) }
}

/** Podgląd dla bieżącego szkicu – chwilę po ostatniej zmianie; odpowiedź na starszą zmianę jest pomijana. */
function usePodglad(szkic: Szkic | null) {
    const [podglad, ustaw] = React.useState<Podglad | null>(null)
    const [blad, ustawBlad] = React.useState('')
    React.useEffect(() => {
        if (!szkic) return
        let zywy = true
        const t = window.setTimeout(async () => {
            const r = await post<Podglad>({ akcja: 'podglad', ustawienia: szkic })
            if (!zywy) return
            if (r.ok) { ustaw(r.dane); ustawBlad('') } else ustawBlad(r.dane.blad ?? 'Nie udało się policzyć podglądu.')
        }, 350)
        return () => { zywy = false; window.clearTimeout(t) }
    }, [szkic])
    return { podglad, blad }
}

function PoleRoku({ etykieta, wartosc, zmien }: { etykieta: string; wartosc: number | null; zmien: (v: number | null) => void }) {
    return <label className="pn-pole"><span>{etykieta}</span><input className="pn-in" type="number" inputMode="numeric" min={1000} max={2999} value={wartosc ?? ''} placeholder="bez ograniczenia" onChange={(e) => zmien(e.target.value === '' ? null : Number(e.target.value))} /></label>
}

function Wybor({ etykieta, zazn, zmien }: { etykieta: string; zazn: boolean; zmien: (v: boolean) => void }) {
    return <label className="pn-wybor"><input type="checkbox" checked={zazn} onChange={(e) => zmien(e.target.checked)} />{etykieta}</label>
}

const dzienSlownie = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', timeZone: 'UTC' })

/** Oba kalendarze razem: właściciela interesuje, ile rocznic wypadnie najwięcej jednego dnia. */
function Liczby({ p }: { p: Podglad }) {
    const l = p.liczby, inne = l.dniNajwiecej.length - 1
    return (
        <dl className="kr-liczby">
            <div><dt>najwięcej jednego dnia</dt><dd><b>{l.najwiecej}</b>{l.najwiecej > 0 && <span className="pn-maly">{dzienSlownie(l.dniNajwiecej[0])}{inne > 0 && ` i ${forma(inne, ['inny dzień', 'inne dni', 'innych dni'])}`}</span>}</dd></div>
            <div><dt>rocznic w roku</dt><dd><b>{l.wydarzen}</b><span className="pn-maly">zmarli {p.wydarzen.kartki} · żyjący {p.wydarzen.zyjacy}</span></dd></div>
            <div><dt>dni bez rocznicy</dt><dd><b>{l.dniPustych}</b><span className="pn-maly">z {l.dni}</span></dd></div>
        </dl>
    )
}

function Adresy({ u, trwa, wykonaj }: { u: UstawieniaPanelu; trwa: boolean; wykonaj: (akcja: 'haslo' | 'uniewaznij', k: Kalendarz) => void }) {
    const [pytanie, ustawPytanie] = React.useState<{ akcja: 'haslo' | 'uniewaznij'; k: Kalendarz } | null>(null)
    const [skopiowano, ustawSkopiowano] = React.useState<Kalendarz | null>(null)
    const zamknij = React.useCallback(() => ustawPytanie(null), [])
    return (
        <section className="pn-karta" aria-labelledby="kr-adresy">
            <h2 id="kr-adresy">adresy dla Home Assistanta</h2>
            <p className="pn-maly">Każdy kalendarz ma osobny adres i hasło. Dodając go w Home Assistancie, wpisz dokładnie podaną nazwę – tablet szuka kalendarza po nazwie.</p>
            <div className="pn-wiersze">
                {KALENDARZY.map((k) => {
                    const a = u.adresy[k], n = KALENDARZE[k]
                    return (
                        <div key={k} className="pn-wiersz kr-adres">
                            <span className="pn-kol pn-kol-wasko"><b>{n.nazwa}</b><span className="pn-maly">{n.opis} · {a ? `hasło z: ${kiedy(a.utworzono)}` : 'adres nieutworzony'}</span></span>
                            {a && <span className="pn-rzad pn-caly-wiersz">
                                <input className="pn-in pn-link-pole" readOnly value={a.adres} aria-label={`adres: ${n.nazwa}`} onFocus={(e) => e.currentTarget.select()} />
                                <button type="button" className="pn-btn" aria-label={`${skopiowano === k ? 'skopiowano' : 'kopiuj'} adres: ${n.nazwa}`} onClick={() => { navigator.clipboard?.writeText(a.adres).then(() => ustawSkopiowano(k)) }}>{skopiowano === k ? 'skopiowano' : 'kopiuj'}</button>
                            </span>}
                            <span className="pn-rzad pn-prawo">
                                {a ? <>
                                    <button type="button" className="pn-btn" disabled={trwa} aria-label={`wymień hasło: ${n.nazwa}`} onClick={() => ustawPytanie({ akcja: 'haslo', k })}>wymień hasło</button>
                                    <button type="button" className="pn-btn pn-blad" disabled={trwa} aria-label={`unieważnij adres: ${n.nazwa}`} onClick={() => ustawPytanie({ akcja: 'uniewaznij', k })}>unieważnij</button>
                                </> : <button type="button" className="pn-btn" disabled={trwa} aria-label={`utwórz adres: ${n.nazwa}`} onClick={() => wykonaj('haslo', k)}>utwórz adres</button>}
                            </span>
                        </div>
                    )
                })}
            </div>
            <Okno otwarte={!!pytanie} tytul={pytanie?.akcja === 'uniewaznij' ? 'unieważnić adres?' : 'wymienić hasło?'} onZamknij={zamknij} stopka={pytanie && <>
                <button type="button" className="pn-btn" onClick={zamknij}>anuluj</button>
                <button type="button" className="pn-btn pn-btn-gl" onClick={() => { const p = pytanie; zamknij(); wykonaj(p.akcja, p.k) }}>{pytanie.akcja === 'uniewaznij' ? 'unieważnij' : 'wymień hasło'}</button>
            </>}>
                {pytanie && <p>{pytanie.akcja === 'uniewaznij'
                    ? <>Kalendarz „{KALENDARZE[pytanie.k].nazwa}” przestanie działać od razu. Nowy adres będzie inny, więc w Home Assistancie trzeba będzie wpisać i adres, i hasło.</>
                    : <>Obecne hasło kalendarza „{KALENDARZE[pytanie.k].nazwa}” przestanie działać od razu. Adres zostaje, nowe hasło wpiszesz w Home Assistancie.</>}</p>}
            </Okno>
        </section>
    )
}

function OknoHasla({ h, onZamknij }: { h: { k: Kalendarz; adres: string; uzytkownik: string; haslo: string } | null; onZamknij: () => void }) {
    const [skopiowano, ustawSkopiowano] = React.useState('')
    const zamknij = React.useCallback(() => { ustawSkopiowano(''); onZamknij() }, [onZamknij])
    return (
        <Okno otwarte={!!h} tytul={h ? KALENDARZE[h.k].nazwa : ''} onZamknij={zamknij} stopka={<button type="button" className="pn-btn pn-btn-gl" onClick={zamknij}>zapisałem hasło</button>}>
            {h && <div className="pn-form-kol">
                <p>Hasło widzisz <b>tylko teraz</b>. Wpisz je od razu w Home Assistancie. Gdy przepadnie, utwórz nowe przyciskiem „wymień hasło”.</p>
                {([['nazwa kalendarza', KALENDARZE[h.k].nazwa], ['adres', h.adres], ['użytkownik', h.uzytkownik], ['hasło', h.haslo]] as const).map(([n, v]) => (
                    <div key={n} className="pn-pole"><span>{n}</span><span className="pn-rzad">
                        <input className="pn-in pn-link-pole" readOnly value={v} aria-label={n} autoComplete="off" onFocus={(e) => e.currentTarget.select()} />
                        <button type="button" className="pn-btn" aria-label={`${skopiowano === n ? 'skopiowano' : 'kopiuj'}: ${n}`} onClick={() => { navigator.clipboard?.writeText(v).then(() => ustawSkopiowano(n)) }}>{skopiowano === n ? 'skopiowano' : 'kopiuj'}</button>
                    </span></div>
                ))}
            </div>}
        </Okno>
    )
}

export default function KalendarzRocznic() {
    const { dane, blad } = useDane<{ ustawienia: UstawieniaPanelu; osoby: OsobaKalendarza[] }>(API)
    // po zapisie – stan z odpowiedzi serwera zamiast wczytanego na początku
    const [zapisane, ustawZapisane] = React.useState<UstawieniaPanelu | null>(null)
    const [zmieniony, ustawZmieniony] = React.useState<Szkic | null>(null)
    const [trwa, ustawTrwa] = React.useState(false)
    const [kom, ustawKom] = React.useState<{ tekst: string; blad?: boolean } | null>(null)
    const [haslo, ustawHaslo] = React.useState<React.ComponentProps<typeof OknoHasla>['h']>(null)
    const u = zapisane ?? dane?.ustawienia ?? null
    const szkic = React.useMemo(() => zmieniony ?? (u ? zUstawien(u) : null), [zmieniony, u])
    const { podglad, blad: bladPodgladu } = usePodglad(szkic)
    const osoby = React.useMemo(() => new Map(dane?.osoby.map((o) => [o.id, o])), [dane])
    // kręgi i opisy pokrewieństwa z ostatniego podglądu – ważne tylko dla osoby, od której je policzono
    const miejscaOsoby = podglad?.osoba ?? null
    const miejsca = React.useMemo(() => new Map(Object.entries(podglad?.miejsca ?? {})), [podglad])
    const [zyja, zmarli] = React.useMemo(() => [true, false].map((z) => new Set((dane?.osoby ?? []).filter((o) => o.zyje === z).map((o) => o.id))), [dane])
    const cele = React.useMemo(() => {
        const cel = (o: OsobaKalendarza, dopisek: string): Cel => ({ id: o.id, nazwa: o.nazwa, rodzaj: 'osoba', dopisek: [miejsca.get(o.id)?.opis, dopisek].filter(Boolean).join(' · '), szukaj: o.wDrzewie })
        const L = dane?.osoby ?? []
        return {
            wszyscy: L.map((o) => cel(o, [o.lata, o.miejsce].filter(Boolean).join(' · '))),
            zyjacy: L.filter((o) => o.zyje).map((o) => cel(o, [o.lata, o.miejsce, o.dzienUrodzenia ? '' : 'bez dnia urodzenia'].filter(Boolean).join(' · '))),
            zmarli: L.filter((o) => !o.zyje).map((o) => cel(o, [o.lata, o.miejsce, o.widocznosc === 'ja' ? 'tylko ja' : ''].filter(Boolean).join(' · '))),
        }
    }, [dane, miejsca])
    React.useEffect(() => {
        if (!zmieniony) return
        const f = (e: BeforeUnloadEvent) => e.preventDefault()
        window.addEventListener('beforeunload', f)
        return () => window.removeEventListener('beforeunload', f)
    }, [zmieniony])
    const zamknijHaslo = React.useCallback(() => ustawHaslo(null), [])

    if (!u || !szkic) return <><h1>kalendarz rocznic</h1>{blad ? <p className="pn-ostrz" role="alert">{blad}</p> : <p className="pn-szary">wczytuję…</p>}</>
    const zmien = (z: Partial<Szkic>) => { ustawKom(null); ustawZmieniony({ ...szkic, ...z }) }
    const zmienZakres = (z: Partial<Zakres>) => zmien({ zakres: { ...szkic.zakres, ...z } })
    const wstrzymane = u.wstrzymane.filter((id) => !szkic.potwierdzone.includes(id) && [...szkic.zyjacy, ...szkic.dodane, ...szkic.wylaczone].includes(id))
    const zapisz = async () => {
        ustawTrwa(true)
        const r = await post<Odpowiedz>({ akcja: 'zapisz', wersja: u.wersja, ustawienia: szkic })
        ustawTrwa(false)
        if (!r.ok) return ustawKom({ tekst: r.dane.blad ?? 'Nie udało się zapisać.', blad: true })
        ustawZapisane(r.dane.ustawienia); ustawZmieniony(null); ustawKom({ tekst: 'Zapisano. Home Assistant pobierze zmianę najpóźniej w ciągu doby.' })
    }
    const wykonaj = async (akcja: 'haslo' | 'uniewaznij', k: Kalendarz) => {
        ustawTrwa(true); ustawKom(null)
        const r = await post<Odpowiedz>({ akcja, kalendarz: k, wersja: u.wersja })
        ustawTrwa(false)
        if (!r.ok) return ustawKom({ tekst: r.dane.blad ?? 'Nie udało się zmienić adresu.', blad: true })
        ustawZapisane(r.dane.ustawienia)
        if (r.dane.haslo && r.dane.uzytkownik) ustawHaslo({ k, adres: r.dane.ustawienia.adresy[k]?.adres ?? '', uzytkownik: r.dane.uzytkownik, haslo: r.dane.haslo })
        else ustawKom({ tekst: `Adres kalendarza „${KALENDARZE[k].nazwa}” jest unieważniony.` })
    }
    const jedna = (etykieta: string, wartosc: string | null, ustaw: (id: string | null) => void, placeholder: string) => (
        <Powiazane etykieta={etykieta} wybrane={wartosc ? [wartosc] : []} cele={cele.wszyscy} dodaj={(c) => ustaw(c.id)} usun={() => ustaw(null)} placeholder={wartosc ? 'zmień: wpisz imię i nazwisko' : placeholder} />
    )
    const lista = (etykieta: string, pole: 'dodane' | 'wylaczone', kogo: Cel[], placeholder = 'wpisz imię i nazwisko') => (
        <Powiazane etykieta={etykieta} wybrane={szkic[pole]} cele={kogo} dodaj={(c) => zmien({ [pole]: [...szkic[pole], c.id] })} usun={(id) => zmien({ [pole]: szkic[pole].filter((x) => x !== id) })} placeholder={placeholder} />
    )
    const liczy = miejscaOsoby !== szkic.osoba
    const zazn = (f: (x: Zaznaczenie) => Zaznaczenie) => zmien(f({ zyjacy: szkic.zyjacy, kregiZyjacych: szkic.kregiZyjacych }))
    const nowi = szkic.osoba && !liczy ? nowiWKregach(szkic, miejsca, zyja) : []
    const nazwyZyjacych = new Map(cele.zyjacy.map((c) => [c.id, c]))
    // zmarli objęci wyborem: × przenosi osobę do „nie pokazuj nigdy”
    const objeci = (podglad?.zmarli ?? []).filter((x) => !szkic.wylaczone.includes(x.id))
    const nazwyObjetych = new Map(cele.zmarli.map((c) => [c.id, c]))
    for (const x of objeci) { const c = nazwyObjetych.get(x.id); if (c && !x.rocznic) nazwyObjetych.set(x.id, { ...c, dopisek: [c.dopisek, 'bez rocznicy'].filter(Boolean).join(' · ') }) }
    const bezRocznicy = objeci.filter((x) => !x.rocznic).length
    const z = szkic.zakres, brakOsoby = ((z.tryb === 'krewni' || z.tryb === 'kregi') && !szkic.osoba) || (z.tryb === 'galaz' && !z.przodek)

    return (
        <>
            <header className="pn-naglowek">
                <div><h1>kalendarz rocznic</h1><p className="pn-maly">rocznice z drzewa na domowym tablecie · na stronie publicznej nic się nie zmienia</p></div>
                <div className="pn-rzad">
                    {zmieniony && <button type="button" className="pn-btn" disabled={trwa} onClick={() => { ustawZmieniony(null); ustawKom(null) }}>porzuć zmiany</button>}
                    <button type="button" className="pn-btn pn-btn-gl" disabled={!zmieniony || trwa} onClick={zapisz}>{zmieniony ? 'zapisz zmiany' : 'zapisane'}</button>
                </div>
            </header>
            {kom && <p className={kom.blad ? 'pn-ostrz' : 'pn-info'} role={kom.blad ? 'alert' : 'status'}>{kom.tekst}</p>}
            {wstrzymane.length > 0 && (
                <div className="pn-ostrz" role="alert"><div className="pn-kol">
                    <span>Po ponownym imporcie drzewa nie ma pewności, czy to te same osoby. Zaznaczeni i dodani nie są teraz w kalendarzu – potwierdź ich albo usuń z list niżej.</span>
                    {wstrzymane.map((id) => <span key={id} className="pn-rzad">{osoby.get(id) ? `${osoby.get(id)!.nazwa} ${osoby.get(id)!.lata}` : `${id} (nie ma w drzewie)`}{osoby.has(id) && <button type="button" className="pn-btn pn-btn-maly" onClick={() => zmien({ potwierdzone: [...szkic.potwierdzone, id] })}>to ta sama osoba</button>}</span>)}
                </div></div>
            )}
            <section className="pn-karta" aria-labelledby="kr-osoba">
                <h2 id="kr-osoba">od kogo liczyć pokrewieństwo</h2>
                <div className="wa wa-w-karcie">{jedna('osoba w drzewie', szkic.osoba, (osoba) => zmien({ osoba, kregiZyjacych: { ...szkic.kregiZyjacych, wlaczone: [], pomijani: [] } }), 'znajdź siebie w drzewie')}</div>
            </section>
            <div className="pn-stosy pn-stosy-szeroko">
                <div className="pn-stos">
                    <section className="pn-karta" aria-labelledby="kr-rodzaje">
                        <h2 id="kr-rodzaje">co pokazywać</h2>
                        <div className="pn-tabela-ramka">
                            <table className="pn-tabela">
                                <thead><tr><th scope="col">rodzaj</th><th scope="col" className="pn-srodek">pokazuj</th><th scope="col" className="pn-srodek">tylko okrągłe</th></tr></thead>
                                <tbody>{KLUCZE_RODZAJOW.map((k) => { const r = szkic.rodzaje[k], ustaw = (x: Partial<typeof r>) => zmien({ rodzaje: { ...szkic.rodzaje, [k]: { ...r, ...x } } }); return (
                                    <tr key={k}><th scope="row">{RODZAJE_ROCZNIC[k]}</th>
                                        <td className="pn-srodek"><input type="checkbox" checked={r.wl} aria-label={`pokazuj: ${RODZAJE_ROCZNIC[k]}`} onChange={(e) => ustaw({ wl: e.target.checked })} /></td>
                                        <td className="pn-srodek"><input type="checkbox" checked={r.okragle} disabled={!r.wl} aria-label={`tylko okrągłe: ${RODZAJE_ROCZNIC[k]}`} onChange={(e) => ustaw({ okragle: e.target.checked })} /></td></tr>
                                ) })}</tbody>
                            </table>
                        </div>
                        <p className="pn-maly">Okrągłe: co 10 lat oraz 25, 75, 125… Liczą się tylko daty z dokładnym dniem. Małżeństwo z rozwodem nie ma rocznicy ślubu.</p>
                    </section>

                    <section className="pn-karta" aria-labelledby="kr-zyjacy">
                        <h2 id="kr-zyjacy">żyjący</h2>
                        <p className="pn-maly">Włącz kręgi, które Cię interesują – zaznaczą się wszyscy żyjący z tych kręgów. Bez zaznaczenia nikt żyjący nie trafi do kalendarza. Rocznica ślubu pojawi się, gdy zaznaczone jest każde z żyjących małżonków.</p>
                        {szkic.osoba ? <Kregi nazwa="kręgi żyjących" miejsca={miejsca} kto={zyja} wlaczone={szkic.kregiZyjacych.wlaczone} malzonkowie={szkic.kregiZyjacych.malzonkowie} zaznaczeni={new Set(szkic.zyjacy)} liczy={liczy}
                            przelacz={(k) => zazn((x) => przelaczKrag(x, k, miejsca, zyja))} przelaczMalzonkow={() => zazn((x) => przelaczMalzonkow(x, miejsca, zyja))} /> : <p className="pn-info">Wskaż wyżej, od kogo liczyć pokrewieństwo – wtedy pojawią się kręgi.</p>}
                        {nowi.length > 0 && <div className="pn-info"><div className="pn-kol">
                            <span>We włączonych kręgach są osoby jeszcze niezaznaczone: {nowi.map((id) => `${osoby.get(id)?.nazwa ?? id} (${miejsca.get(id)?.opis ?? ''})`).join(', ')}.</span>
                            <span className="pn-rzad"><button type="button" className="pn-btn pn-btn-maly" onClick={() => zazn((x) => zaznacz(x, nowi))}>zaznacz</button><button type="button" className="pn-btn pn-btn-maly" onClick={() => zazn((x) => odznacz(x, nowi, miejsca))}>pomiń</button></span>
                        </div></div>}
                        <div className="wa wa-w-karcie">
                            <Powiazane etykieta={`zaznaczeni · ${szkic.zyjacy.length}`} wybrane={szkic.zyjacy} cele={cele.zyjacy} ukryjWybrane dodaj={(c) => zazn((x) => zaznacz(x, [c.id]))} usun={() => undefined} placeholder="dodaj pojedynczą osobę: imię i nazwisko" />
                            {szkic.zyjacy.length > 0 && <details className="kr-zaznaczeni" open={szkic.zyjacy.length <= 12}>
                                <summary>lista zaznaczonych – × odznacza jedną osobę</summary>
                                <Pastylki wybrane={szkic.zyjacy} nazwy={nazwyZyjacych} usun={(id) => zazn((x) => odznacz(x, [id], miejsca))} />
                            </details>}
                        </div>
                    </section>
                </div>
                <div className="pn-stos">
                    <section className="pn-karta" aria-labelledby="kr-zakres">
                        <h2 id="kr-zakres">zmarli – czyje rocznice</h2>
                        <div className="wa wa-w-karcie">
                            <div className="pn-seg" role="group" aria-label="zakres osób">{TRYBY.map(([k, n]) => <button key={k} type="button" aria-pressed={z.tryb === k} onClick={() => zmienZakres({ tryb: k })}>{n}</button>)}</div>
                            {z.tryb === 'kregi' && szkic.osoba && <Kregi nazwa="kręgi zmarłych" miejsca={miejsca} kto={zmarli} wlaczone={z.kregi} malzonkowie={z.malzonkowie} liczy={liczy}
                                przelacz={(k) => zmienZakres({ kregi: z.kregi.includes(k) ? z.kregi.filter((x) => x !== k) : [...z.kregi, k] })} przelaczMalzonkow={() => zmienZakres({ malzonkowie: !z.malzonkowie })} />}
                            {z.tryb === 'galaz' && jedna('gałąź zaczyna się od', z.przodek, (przodek) => zmienZakres({ przodek }), 'wpisz przodka')}
                            {brakOsoby && <p className="pn-ostrz">{z.tryb !== 'galaz' ? 'Wskaż wyżej, od kogo liczyć pokrewieństwo' : 'Wskaż przodka, od którego zaczyna się gałąź'} – bez tego kartek nie będzie.</p>}
                            <div className="pn-formularz">
                                {(z.tryb === 'krewni' || z.tryb === 'galaz') && <label className="pn-pole"><span>{z.tryb === 'krewni' ? 'pokoleń wstecz' : 'pokoleń w dół'}</span>
                                    <input className="pn-in" type="number" inputMode="numeric" min={0} max={MAKS_POKOLEN_ZAKRESU} value={z.pokolenia ?? ''} placeholder="wszystkie" onChange={(e) => zmienZakres({ pokolenia: e.target.value === '' ? null : Math.min(MAKS_POKOLEN_ZAKRESU, Math.max(0, Math.trunc(Number(e.target.value)))) })} /></label>}
                                <PoleRoku etykieta="urodzeni od roku" wartosc={z.urodzeniOd} zmien={(urodzeniOd) => zmienZakres({ urodzeniOd })} />
                                <PoleRoku etykieta="urodzeni do roku" wartosc={z.urodzeniDo} zmien={(urodzeniDo) => zmienZakres({ urodzeniDo })} />
                            </div>
                            {z.tryb === 'krewni' && <Wybor etykieta="także rodzeństwo przodków i ich rodziny" zazn={z.boczni} zmien={(boczni) => zmienZakres({ boczni })} />}
                            {(z.tryb === 'krewni' || z.tryb === 'galaz') && <Wybor etykieta="także małżonkowie tych osób" zazn={z.malzonkowie} zmien={(malzonkowie) => zmienZakres({ malzonkowie })} />}
                            {podglad && !brakOsoby && <div className="pn-pole">
                                <span>{`objęci wyborem · ${objeci.length}`}</span>
                                {objeci.length > 0 ? <details className="kr-zaznaczeni" key={z.tryb} open={objeci.length <= 12}>
                                    <summary>lista osób – × wyklucza jedną osobę</summary>
                                    <Pastylki wybrane={objeci.map((x) => x.id)} nazwy={nazwyObjetych} usun={(id) => zmien({ dodane: szkic.dodane.filter((x) => x !== id), wylaczone: [...szkic.wylaczone, id] })} />
                                </details> : <span className="pn-maly">Ten wybór nie obejmuje nikogo.</span>}
                                {bezRocznicy > 0 && <span className="pn-maly">Bez rocznicy: {bezRocznicy} – zwykle brakuje daty z dokładnym dniem.</span>}
                            </div>}
                            {lista('dodaj mimo zakresu', 'dodane', cele.zmarli)}
                            {lista('nie pokazuj nigdy', 'wylaczone', cele.wszyscy)}
                        </div>
                        <p className="pn-maly">Osoby z kartą „tylko ja” pojawią się dopiero po dodaniu ich tutaj z nazwiska.</p>
                    </section>
                </div>
            </div>
            <section className="pn-karta" aria-labelledby="kr-podglad">
                <div className="pn-naglowek">
                    <h2 id="kr-podglad">przegląd rocznic{zmieniony ? ' – zmiany jeszcze niezapisane' : ''}</h2>
                    {zmieniony && <button type="button" className="pn-btn pn-btn-gl" disabled={trwa} onClick={zapisz}>zapisz zmiany z przeglądu</button>}
                </div>
                {bladPodgladu && <p className="pn-ostrz" role="alert">{bladPodgladu}</p>}
                {podglad ? <>
                    <Liczby p={podglad} />
                    {podglad.zyjacyWZakresie.length > 0 && <details className="kr-zaznaczeni">
                        <summary>Wybór zmarłych obejmuje też {forma(podglad.zyjacyWZakresie.length, ['osobę', 'osoby', 'osób'])} uznane za żyjące – kto to i dlaczego nie mają kartek</summary>
                        <p className="pn-maly">W drzewie nie mają zapisu zgonu, a według dat mogą jeszcze żyć (albo są oznaczone jako żyjące). Jeśli ktoś żyje i chcesz mieć jego urodziny, zaznacz go w części „żyjący”. Jeśli nie żyje, uzupełnij to na jego karcie w drzewie – wtedy trafi do zmarłych sam.</p>
                        <ul className="kr-nazwiska">{podglad.zyjacyWZakresie.map((id) => <li key={id}>{osoby.get(id)?.nazwa ?? id} <span className="pn-maly">{[miejsca.get(id)?.opis, osoby.get(id)?.lata].filter(Boolean).join(' · ')}</span></li>)}</ul>
                    </details>}
                    <Przeglad p={podglad} x={szkic} zmien={({ wylaczone, pominiete }) => zmien({ wylaczone, pominiete })} odKogo={szkic.osoba ? osoby.get(szkic.osoba)?.nazwa ?? null : null} />
                </> : !bladPodgladu && <p className="pn-szary">liczę…</p>}
            </section>
            <Adresy u={u} trwa={trwa} wykonaj={wykonaj} />
            <OknoHasla h={haslo} onZamknij={zamknijHaslo} />
        </>
    )
}
