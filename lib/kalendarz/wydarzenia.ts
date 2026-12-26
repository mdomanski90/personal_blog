// Kalendarz rocznic: które rocznice z drzewa trafiają do kalendarza, w jakiej kolejności i z jakim tekstem. Czyste funkcje –
// dane i dzień bieżący przychodzą z zewnątrz (lib/kalendarz/dane.ts), więc testy działają na osobach syntetycznych.
//
// Kto żyje: reguła serwisu (czyZyje), liczona przy każdym wywołaniu, nie z pamięci stanOsob() – ta nie odświeża się po Nowym Roku.
// Osoba żyjąca trafia do kalendarza wyłącznie po zaznaczeniu, także jako jedno z małżonków. Daty: tylko pełny dzień, bez „około”,
// „niepewna” i przedziałów; chrzest nie zastępuje urodzenia, pogrzeb – zgonu. Dzień taki, jak zapisany w drzewie (decyzja 4A).
import { parsujEdtf } from '../edtf'
import { czyZyje, zdarzenie, type Osoba, type Rodzina, type Zdarzenie } from '../osoby/model'
import type { StanOsob } from '../osoby/dane'
import { formaPoLiczbie } from '../tekst'
import { wKregach } from './kregi'
import { malzonkowieOsoby, miejscaWKregach, nazwaPary, opisPary, pokrewienstwa, potomkowie, przodkowie, rodzinaMalzonka, skrocPra, type Pokrewienstwo } from './pokrewienstwo'
import { nazwaZRodem } from '../osoby/nazwisko-zony'
import { kluczRocznicy, type Kalendarz, type RodzajRocznicy, type UstawieniaKalendarza, type Zakres } from './ustawienia'

export type StanDrzewa = Pick<StanOsob, 'drzewo' | 'relacje' | 'lata'> & { widocznosc: (id: string) => 'publiczne' | 'bliscy' | 'ja' }
/** To, czego potrzebuje wybór – wskazania osób już sprawdzone (bez wstrzymanych po imporcie). */
export type Wybor = Pick<UstawieniaKalendarza, 'rodzaje' | 'osoba' | 'zakres'> & { dodane: ReadonlySet<string>; wylaczone: ReadonlySet<string>; zyjacy: ReadonlySet<string>; pominiete: ReadonlySet<string> }

export interface Dzien { rok: number; miesiac: number; dzien: number }

/** Rocznica jako fakt (jeszcze bez konkretnego roku kalendarzowego). */
export interface Rocznica {
    rodzaj: RodzajRocznicy
    kalendarz: Kalendarz
    data: Dzien
    /** jedna osoba albo mąż i żona */
    osoby: string[]
}

export interface Wydarzenie extends Rocznica {
    /** dzień w kalendarzu, RRRR-MM-DD */
    dnia: string
    lat: number
    okragla: boolean
    priorytet: number
    /** 1 = pierwsza kartka dnia; bez powtórzeń w dniu i kalendarzu */
    kolejnosc: number
    tytul: string
    zdanie: string
    lata: string | null
    pokrewienstwo: string | null
    /** kim jest dla osoby odniesienia – pełniejszy opis tylko do panelu, nie trafia do pliku */
    ktoTo: string | null
}

export const DNI_WSTECZ = 1
export const DNI_NAPRZOD = 400

// ---------- daty ----------
const DOBA = 86_400_000
const dwa = (n: number) => String(n).padStart(2, '0')
export const dzienIso = (d: Dzien) => `${String(d.rok).padStart(4, '0')}-${dwa(d.miesiac)}-${dwa(d.dzien)}`
export const przesun = (iso: string, dni: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + dni * DOBA).toISOString().slice(0, 10)
/** Dzień bieżący w Polsce (serwer pracuje w UTC). */
export const dzisWPolsce = (teraz = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(teraz)
const przestepny = (r: number) => new Date(Date.UTC(r, 2, 0)).getUTCDate() === 29

/** Pełny dzień z zapisu zdarzenia albo null (sam rok, miesiąc, „około”, „niepewna”, przedział, zapis nieczytelny). */
export function pelnyDzien(z: Zdarzenie | undefined): Dzien | null {
    const d = parsujEdtf(z?.data)
    if (!d || d.przedzial || !d.od || d.od.precyzja !== 'dzien' || d.od.okolo || d.od.niepewna) return null
    return { rok: d.od.rok, miesiac: d.od.miesiac!, dzien: d.od.dzien! }
}

/** Dzień rocznicy w danym roku; 29 lutego w roku zwykłym – 28 lutego. */
export const wRoku = (d: Dzien, rok: number) => dzienIso({ rok, miesiac: d.miesiac, dzien: d.miesiac === 2 && d.dzien === 29 && !przestepny(rok) ? 28 : d.dzien })

/** Okrągła: co 10 lat oraz 25, 75, 125… */
export const okragla = (lat: number) => lat > 0 && (lat % 10 === 0 || lat % 25 === 0)

// ---------- zakres osób ----------
/** Osoby objęte zakresem (bez dodanych i wyłączonych). Brak osoby odniesienia albo przodka przy „krewni”/„gałąź” – nikt. */
export function osobyZakresu(s: StanDrzewa, z: Zakres, ja: string | null): Set<string> {
    const d = { osoby: s.drzewo.osoby, relacje: s.relacje }
    let wyn = new Set<string>()
    const ile = z.pokolenia ?? Infinity
    if (z.tryb === 'cale') wyn = new Set(d.osoby.keys())
    else if (z.tryb === 'krewni' && ja && d.osoby.has(ja)) {
        const gora = przodkowie(d, ja, ile)
        for (const x of gora.keys()) wyn.add(x)
        for (const x of z.boczni ? gora.keys() : [ja]) for (const p of potomkowie(d, x).keys()) wyn.add(p)
    } else if (z.tryb === 'galaz' && z.przodek && d.osoby.has(z.przodek)) wyn = new Set(potomkowie(d, z.przodek, ile).keys())
    else if (z.tryb === 'kregi' && ja) { for (const [id, m] of miejscaWKregach(d, ja)) if (wKregach(m, z.kregi, z.malzonkowie)) wyn.add(id) }
    if (z.malzonkowie && z.tryb !== 'cale' && z.tryb !== 'kregi') for (const x of [...wyn]) for (const m of malzonkowieOsoby(d, x)) wyn.add(m)
    if (z.urodzeniOd != null || z.urodzeniDo != null) for (const x of [...wyn]) {
        const r = s.lata.get(x)
        if (r == null || (z.urodzeniOd != null && r < z.urodzeniOd) || (z.urodzeniDo != null && r > z.urodzeniDo)) wyn.delete(x)
    }
    return wyn
}

// ---------- wybór ----------
const maNazwe = (o: Osoba) => !!`${o.imiona}${o.nazwisko}`.trim()

/** Zmarły, którego wolno pokazać: nie wyłączony; „tylko ja” – dopiero po ręcznym dodaniu. */
const zmarlyDozwolony = (s: StanDrzewa, w: Wybor, id: string) => !w.wylaczone.has(id) && (s.widocznosc(id) !== 'ja' || w.dodane.has(id))

/** Zmarli objęci wyborem (zakres, dodani, bez wyłączonych) – także ci bez pełnej daty, których rocznicy nie będzie. */
export function zmarliWWyborze(s: StanDrzewa, w: Wybor, rokTeraz: number, zakres = osobyZakresu(s, w.zakres, w.osoba)): Set<string> {
    return new Set([...s.drzewo.osoby.values()].filter((o) => maNazwe(o) && !czyZyje(o, s.lata.get(o.id), rokTeraz) && zmarlyDozwolony(s, w, o.id) && (zakres.has(o.id) || w.dodane.has(o.id))).map((o) => o.id))
}

export function rocznice(s: StanDrzewa, w: Wybor, rokTeraz: number): Rocznica[] {
    const zyje = (id: string) => czyZyje(s.drzewo.osoby.get(id)!, s.lata.get(id), rokTeraz)
    const zakres = osobyZakresu(s, w.zakres, w.osoba)
    const zmarli = zmarliWWyborze(s, w, rokTeraz, zakres)
    const zyjacyDozwolony = (id: string) => !w.wylaczone.has(id) && w.zyjacy.has(id)
    const wyn: Rocznica[] = []
    for (const o of s.drzewo.osoby.values()) {
        if (!maNazwe(o)) continue
        if (zyje(o.id)) {
            const d = pelnyDzien(zdarzenie(o, 'urodzenie'))
            if (w.rodzaje.urodziny.wl && d && zyjacyDozwolony(o.id)) wyn.push({ rodzaj: 'urodziny', kalendarz: 'zyjacy', data: d, osoby: [o.id] })
            continue
        }
        if (!zmarli.has(o.id)) continue
        for (const [rodzaj, zd] of [['rocznica_urodzin', 'urodzenie'], ['rocznica_smierci', 'zgon']] as const) {
            const d = w.rodzaje[rodzaj].wl ? pelnyDzien(zdarzenie(o, zd)) : null
            if (d) wyn.push({ rodzaj, kalendarz: 'kartki', data: d, osoby: [o.id] })
        }
    }
    if (w.rodzaje.rocznica_slubu.wl) for (const f of s.drzewo.rodziny.values()) {
        const para = malzonkowie(s, f), d = pelnyDzien(zdarzenie(f, 'slub'))
        if (!para || !d || f.zdarzenia.some((z) => z.rodzaj === 'rozwod')) continue
        if (!para.every((x) => (zyje(x) ? zyjacyDozwolony(x) : zmarlyDozwolony(s, w, x)))) continue
        const zywi = para.some(zyje)
        // para zmarłych – według zakresu; z żyjącym – o obecności decyduje samo zaznaczenie
        if (!zywi && !para.some((x) => zakres.has(x) || w.dodane.has(x))) continue
        wyn.push({ rodzaj: 'rocznica_slubu', kalendarz: zywi ? 'zyjacy' : 'kartki', data: d, osoby: para })
    }
    return w.pominiete.size ? wyn.filter((r) => !w.pominiete.has(kluczRocznicy(r.rodzaj, r.osoby))) : wyn
}

function malzonkowie(s: StanDrzewa, f: Rodzina): string[] | null {
    const para = [f.maz, f.zona].map((x) => (x ? s.drzewo.osoby.get(x) : undefined))
    return para.every((o) => o && maNazwe(o)) && f.maz !== f.zona ? [f.maz!, f.zona!] : null
}

// ---------- teksty ----------
const jednaLinia = (t: string) => t.replace(/\s+/g, ' ').trim()
export const nazwa = (o: Osoba) => jednaLinia(`${o.imiona} ${o.nazwisko}`)

/** Przy ślubie panna młoda ma jeszcze swoje nazwisko; w pozostałych rocznicach żona – z rodem i nazwiskiem męża. */
export function nazwyRocznicy(s: Pick<StanDrzewa, 'drzewo' | 'relacje'>, ids: readonly string[]): string[] {
    const osoby = ids.map((id) => s.drzewo.osoby.get(id)!)
    return osoby.length > 1 ? osoby.map(nazwa) : osoby.map((o) => nazwaZRodem(s, o))
}

/** Lata życia zmarłego, gdy znane są oba: „1906–1981”, „ok. 1840–1912”; inaczej null. Te same zdarzenia co na karcie osoby. */
export function lataZmarlego(o: Osoba): string | null {
    const rok = (z: Zdarzenie | undefined) => {
        const d = parsujEdtf(z?.data)
        if (!d || d.przedzial || !d.od || d.od.precyzja === 'dekada' || d.od.precyzja === 'wiek') return null
        return `${d.od.okolo || d.od.niepewna ? 'ok. ' : ''}${d.od.rok}`
    }
    const u = rok(zdarzenie(o, 'urodzenie', 'chrzest')), z = rok(zdarzenie(o, 'zgon', 'pogrzeb'))
    return u && z ? `${u}–${z}` : null
}

const lat = (n: number) => `${n} ${formaPoLiczbie(n, ['rok', 'lata', 'lat'])}`

/** `nazwy` – jak w pliku: żona „Anna z Kowalskich Nowaczuk”, a przy ślubie oboje pod nazwiskami rodowymi (nazwyRocznicy). */
export function teksty(r: Rocznica, ile: number, osoby: Osoba[], nazwy: string[]): { tytul: string; zdanie: string } {
    const [o] = osoby, kto = nazwy.join(' i ')
    // płeć niepodana – zdanie bez czasownika zamiast zgadywania formy
    const czasownik = (m: string, k: string, bez: string) => (o.plec === 'M' ? `${m} ${kto}` : o.plec === 'K' ? `${k} ${kto}` : `${bez}: ${kto}`)
    switch (r.rodzaj) {
        case 'urodziny': return { tytul: `${kto} – ${ile}. urodziny`, zdanie: `${kto} kończy ${lat(ile)}` }
        case 'rocznica_urodzin': return { tytul: `${kto} – ${ile}. rocznica urodzin`, zdanie: czasownik('urodził się', 'urodziła się', 'rocznica urodzin') }
        case 'rocznica_slubu': return { tytul: `${kto} – ${ile}. rocznica ślubu`, zdanie: `pobrali się ${kto}` }
        case 'rocznica_smierci': return { tytul: `${kto} – ${ile}. rocznica śmierci`, zdanie: czasownik('zmarł', 'zmarła', 'rocznica śmierci') }
    }
}

// ---------- kolejność ----------
const BEZ_POKREWIENSTWA = 99
const KOLEJ_RODZAJU: Record<RodzajRocznicy, number> = { urodziny: 0, rocznica_urodzin: 1, rocznica_slubu: 2, rocznica_smierci: 3 }

/** PRIORITY 1–9: okrągłe 1–4, pozostałe 5–9; wewnątrz bliższe pokrewieństwo (do 2 stopni, 3–4, 5–6, dalej, bez pokrewieństwa). */
export function priorytet(czyOkragla: boolean, stopien: number): number {
    const g = stopien <= 2 ? 0 : stopien <= 4 ? 1 : stopien <= 6 ? 2 : 3
    return czyOkragla ? 1 + g : 5 + g + (stopien >= BEZ_POKREWIENSTWA ? 1 : 0)
}

/** Wydarzenia od `od` do `doDnia` włącznie (RRRR-MM-DD), dzień po dniu, w dniu według kolejności. Oba kalendarze naraz. */
export function wydarzenia(s: StanDrzewa, w: Wybor, od: string, doDnia: string, rokTeraz: number): Wydarzenie[] {
    const pokr: Map<string, Pokrewienstwo> = w.osoba ? pokrewienstwa({ osoby: s.drzewo.osoby, relacje: s.relacje }, w.osoba) : new Map()
    const poMalzonku = w.osoba ? rodzinaMalzonka({ osoby: s.drzewo.osoby, relacje: s.relacje }, w.osoba, pokr) : new Map<string, { opis: string }>()
    const wyn: (Wydarzenie & { klucz: (number | string)[] })[] = []
    for (const r of rocznice(s, w, rokTeraz)) {
        const osoby = r.osoby.map((id) => s.drzewo.osoby.get(id)!)
        const stopien = Math.min(...r.osoby.map((id) => pokr.get(id)?.stopien ?? BEZ_POKREWIENSTWA))
        for (let rok = Number(od.slice(0, 4)); rok <= Number(doDnia.slice(0, 4)); rok++) {
            const ile = rok - r.data.rok, dnia = wRoku(r.data, rok)
            if (ile < 1 || dnia < od || dnia > doDnia) continue
            const okr = okragla(ile)
            if (w.rodzaje[r.rodzaj].okragle && !okr) continue
            const p = priorytet(okr, stopien)
            wyn.push({
                ...r, dnia, lat: ile, okragla: okr, priorytet: p, kolejnosc: 0, ...teksty(r, ile, osoby, nazwyRocznicy(s, r.osoby)),
                lata: r.osoby.length === 1 && r.rodzaj !== 'urodziny' ? lataZmarlego(osoby[0]) : null,
                pokrewienstwo: r.osoby.length === 1 ? pokr.get(r.osoby[0])?.nazwa ?? null : nazwaPary(pokr.get(r.osoby[0]), pokr.get(r.osoby[1])),
                ktoTo: skrocPra((r.osoby.length === 1 ? pokr.get(r.osoby[0])?.opis : opisPary(pokr.get(r.osoby[0]), pokr.get(r.osoby[1]))) ?? r.osoby.map((id) => poMalzonku.get(id)?.opis).filter(Boolean).join(' i ')) || null,
                klucz: [p, stopien, KOLEJ_RODZAJU[r.rodzaj], -ile, r.osoby.join('+')],
            })
        }
    }
    const por = (a: (number | string)[], b: (number | string)[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0 }
    wyn.sort((a, b) => (a.dnia === b.dnia ? por(a.klucz, b.klucz) : a.dnia < b.dnia ? -1 : 1))
    const licznik = new Map<string, number>()
    return wyn.map(({ klucz: _klucz, ...x }) => {
        const k = `${x.dnia}|${x.kalendarz}`, n = (licznik.get(k) ?? 0) + 1
        licznik.set(k, n)
        return { ...x, kolejnosc: n }
    })
}

// ---------- liczby ----------
export interface LiczbyKalendarza { wydarzen: number; srednio: number; najwiecej: number; /** dni z największą liczbą, po kolei */ dniNajwiecej: string[]; dniPustych: number; dni: number }
export function policz(L: { dnia: string }[], od: string, dni: number): LiczbyKalendarza {
    const m = new Map<string, number>(), koniec = przesun(od, dni - 1)
    let n = 0
    for (const x of L) if (x.dnia >= od && x.dnia <= koniec) { m.set(x.dnia, (m.get(x.dnia) ?? 0) + 1); n++ }
    const najwiecej = Math.max(0, ...m.values())
    return { wydarzen: n, srednio: Math.round((n / dni) * 100) / 100, najwiecej, dniNajwiecej: [...m].filter(([, ile]) => ile === najwiecej).map(([d]) => d).sort(), dniPustych: dni - m.size, dni }
}
