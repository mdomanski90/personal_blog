// Kalendarz rocznic (etap 2, decyzje właściciela 25–26.12.2026): ustawienia zapisane w content/_panel/kalendarz.json.
// Plik wspólny dla serwera, panelu i testów – bez fs. Odczyt i zapis: lib/kalendarz/dane.ts.

import { poprawKregi, type KregiZyjacych } from './kregi'

export const RODZAJE_ROCZNIC = {
    urodziny: 'urodziny żyjących',
    rocznica_urodzin: 'rocznice urodzin zmarłych',
    rocznica_slubu: 'rocznice ślubu',
    rocznica_smierci: 'rocznice śmierci',
} as const
export type RodzajRocznicy = keyof typeof RODZAJE_ROCZNIC
export const KLUCZE_RODZAJOW = Object.keys(RODZAJE_ROCZNIC) as RodzajRocznicy[]

/** Dwa osobne kalendarze; nazwy są umową z projektem tabletu – nie zmieniać. */
export const KALENDARZE = {
    kartki: { nazwa: 'Rocznice kartki', opis: 'tylko zmarli' },
    zyjacy: { nazwa: 'Rocznice żyjący', opis: 'tylko osoby zaznaczone przez Ciebie' },
} as const
export type Kalendarz = keyof typeof KALENDARZE
export const jestKalendarzem = (x: unknown): x is Kalendarz => typeof x === 'string' && Object.hasOwn(KALENDARZE, x)

export type TrybZakresu = 'cale' | 'krewni' | 'galaz' | 'kregi'
export const MAKS_POKOLEN_ZAKRESU = 20

export interface Zakres {
    tryb: TrybZakresu
    /** gałąź: przodek, od którego się zaczyna */
    przodek: string | null
    /** krewni: ile pokoleń wstecz od osoby odniesienia; gałąź: ile pokoleń w dół od przodka; null – bez ograniczenia */
    pokolenia: number | null
    /** kręgi: które (lib/kalendarz/kregi.ts) */
    kregi: string[]
    /** krewni: także rodzeństwo przodków i ich potomkowie (nie tylko linia prosta) */
    boczni: boolean
    /** także małżonkowie osób z zakresu */
    malzonkowie: boolean
    /** rok urodzenia osoby (podany albo szacowany z rodziny) */
    urodzeniOd: number | null
    urodzeniDo: number | null
}

/**
 * Wskazanie konkretnej osoby. Identyfikator może po ponownym imporcie drzewa należeć do kogoś innego („…-2” nadawane po kolei),
 * dlatego obok niego jest ślad: który import był wtedy w drzewie i skrót imienia, nazwiska i daty urodzenia (lib/kalendarz/dane.ts).
 */
export interface Wskazanie { id: string; odcisk: string; import: string }

export interface AdresKalendarza { id: string; skrot: string; utworzono: string }

export interface UstawieniaKalendarza {
    wersja: number
    /** tajny klucz do UID i śladów osób – powstaje przy pierwszym zapisie, nigdy nie wychodzi z serwera */
    klucz: string
    rodzaje: Record<RodzajRocznicy, { wl: boolean; okragle: boolean }>
    /** osoba, od której liczone jest pokrewieństwo („ja w drzewie”) */
    osoba: string | null
    zakres: Zakres
    /** zmarli dodani mimo zakresu (także „tylko ja”) */
    dodane: Wskazanie[]
    /** osoby, których nie ma w żadnym kalendarzu */
    wylaczone: Wskazanie[]
    /** pojedyncze rocznice wykluczone w przeglądzie: „rodzaj:osoba” albo „rocznica_slubu:osoba+osoba” (kluczRocznicy) */
    pominiete: string[]
    /** żyjący zaznaczeni przez właściciela – domyślnie nikt */
    zyjacy: Wskazanie[]
    /** kręgi, z których zaznaczono żyjących – pomoc panelu; o kalendarzu decyduje tylko lista `zyjacy` */
    kregiZyjacych: KregiZyjacych
    adresy: Partial<Record<Kalendarz, AdresKalendarza>>
}

export const domyslne = (): UstawieniaKalendarza => ({
    wersja: 0, klucz: '',
    rodzaje: { urodziny: { wl: true, okragle: false }, rocznica_urodzin: { wl: true, okragle: false }, rocznica_slubu: { wl: true, okragle: false }, rocznica_smierci: { wl: true, okragle: false } },
    osoba: null,
    zakres: { tryb: 'cale', przodek: null, pokolenia: null, kregi: [], boczni: true, malzonkowie: true, urodzeniOd: null, urodzeniDo: null },
    dodane: [], wylaczone: [], pominiete: [], zyjacy: [], kregiZyjacych: { wlaczone: [], malzonkowie: true, pomijani: [] }, adresy: {},
})

const ID = /^[a-z0-9][a-z0-9-]{0,80}$/
export const idOsoby = (x: unknown): string | null => (typeof x === 'string' && ID.test(x) ? x : null)
const calkowita = (x: unknown, od: number, dO: number): number | null => (typeof x === 'number' && Number.isInteger(x) && x >= od && x <= dO ? x : null)
const obiekt = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : {})

export function poprawRodzaje(x: unknown): UstawieniaKalendarza['rodzaje'] {
    const o = obiekt(x), d = domyslne().rodzaje
    for (const k of KLUCZE_RODZAJOW) {
        const r = obiekt(o[k])
        d[k] = { wl: typeof r.wl === 'boolean' ? r.wl : d[k].wl, okragle: r.okragle === true }
    }
    return d
}

export function poprawZakres(x: unknown): Zakres {
    const o = obiekt(x), d = domyslne().zakres
    return {
        tryb: o.tryb === 'krewni' || o.tryb === 'galaz' || o.tryb === 'kregi' ? o.tryb : 'cale',
        przodek: idOsoby(o.przodek),
        pokolenia: calkowita(o.pokolenia, 0, MAKS_POKOLEN_ZAKRESU),
        kregi: poprawKregi(o.kregi),
        boczni: typeof o.boczni === 'boolean' ? o.boczni : d.boczni,
        malzonkowie: typeof o.malzonkowie === 'boolean' ? o.malzonkowie : d.malzonkowie,
        urodzeniOd: calkowita(o.urodzeniOd, 1000, 2999),
        urodzeniDo: calkowita(o.urodzeniDo, 1000, 2999),
    }
}

/** Klucz rocznicy do wykluczania – bez roku, więc poprawka daty w drzewie nie przywraca wykluczonej. */
export const kluczRocznicy = (rodzaj: RodzajRocznicy, osoby: readonly string[]) => `${rodzaj}:${[...osoby].sort().join('+')}`
export function poprawPominiete(x: unknown): string[] {
    return [...new Set((Array.isArray(x) ? x : []).filter((v): v is string => {
        const [r, o, ...reszta] = typeof v === 'string' ? v.split(':') : []
        return Object.hasOwn(RODZAJE_ROCZNIC, r ?? '') && !!o && !reszta.length && o.split('+').length <= 2 && o.split('+').every((i) => !!idOsoby(i))
    }))]
}

export function poprawKregiZyjacych(x: unknown): KregiZyjacych {
    const o = obiekt(x)
    return { wlaczone: poprawKregi(o.wlaczone), malzonkowie: o.malzonkowie !== false, pomijani: [...new Set((Array.isArray(o.pomijani) ? o.pomijani : []).map(idOsoby).filter((v): v is string => !!v))] }
}

function poprawWskazania(x: unknown): Wskazanie[] {
    const wyn = new Map<string, Wskazanie>()
    for (const v of Array.isArray(x) ? x : []) {
        const o = obiekt(v), id = idOsoby(o.id)
        if (id && typeof o.odcisk === 'string' && typeof o.import === 'string') wyn.set(id, { id, odcisk: o.odcisk, import: o.import })
    }
    return [...wyn.values()]
}

/** Zapisany plik → ustawienia; nieznane i błędne pola pomijane (zły wpis nikogo nie dodaje do kalendarza). */
export function odczytajUstawienia(j: unknown): UstawieniaKalendarza {
    const o = obiekt(j), adresy: UstawieniaKalendarza['adresy'] = {}
    for (const k of Object.keys(KALENDARZE) as Kalendarz[]) {
        const a = obiekt(obiekt(o.adresy)[k])
        if (typeof a.id === 'string' && /^[a-z0-9]{8,40}$/.test(a.id) && typeof a.skrot === 'string' && /^[a-f0-9]{64}$/.test(a.skrot))
            adresy[k] = { id: a.id, skrot: a.skrot, utworzono: typeof a.utworzono === 'string' ? a.utworzono : '' }
    }
    return {
        wersja: calkowita(o.wersja, 0, Number.MAX_SAFE_INTEGER) ?? 0,
        klucz: typeof o.klucz === 'string' && /^[a-f0-9]{64}$/.test(o.klucz) ? o.klucz : '',
        rodzaje: poprawRodzaje(o.rodzaje), osoba: idOsoby(o.osoba), zakres: poprawZakres(o.zakres),
        dodane: poprawWskazania(o.dodane), wylaczone: poprawWskazania(o.wylaczone), pominiete: poprawPominiete(o.pominiete), zyjacy: poprawWskazania(o.zyjacy), kregiZyjacych: poprawKregiZyjacych(o.kregiZyjacych), adresy,
    }
}
