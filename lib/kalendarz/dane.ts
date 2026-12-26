// Kalendarz rocznic – strona serwera: plik ustawień content/_panel/kalendarz.json (poza repozytorium, w kopiach), tajne adresy i gotowy plik.
// Hasło adresu: 256 bitów losowych, w pliku tylko skrót SHA-256, pokazywane raz. Nie trafia do adresu (Basic), więc nie ma go w dziennikach
// nginx (zapisują adres), a aplikacja nigdy go nie wypisuje.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { numerKat } from '../katalog/dane'
import { sladImportu, stanOsob } from '../osoby/dane'
import { zdarzenie, type Osoba } from '../osoby/model'
import { ADRES_STRONY } from '../strona'
import { normalizuj } from '../tekst'
import { plikIcs } from './ics'
import { domyslne, idOsoby, jestKalendarzem, KALENDARZE, odczytajUstawienia, poprawKregiZyjacych, poprawPominiete, poprawRodzaje, poprawZakres, type Kalendarz, type UstawieniaKalendarza, type Wskazanie } from './ustawienia'
import { dzisWPolsce, DNI_NAPRZOD, DNI_WSTECZ, przesun, wydarzenia, type StanDrzewa, type Wybor, type Wydarzenie } from './wydarzenia'

const plikUstawien = (korzen = process.cwd()) => path.join(/*turbopackIgnore: true*/ korzen, 'content', '_panel', 'kalendarz.json')
export class KonfliktKalendarza extends Error { constructor() { super('Ustawienia kalendarza zmieniły się w międzyczasie. Nic nie zapisano – odśwież stronę i powtórz.') } }

/** Brak pliku = ustawienia domyślne (nikt z żyjących, żadnych adresów). Plik nieczytelny – błąd, nie domyślne: zapis by go nadpisał. */
export function wczytajUstawienia(korzen = process.cwd()): UstawieniaKalendarza {
    let t: string
    try { t = fs.readFileSync(/*turbopackIgnore: true*/ plikUstawien(korzen), 'utf8') } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return domyslne()
        throw new Error('Nie można odczytać ustawień kalendarza (content/_panel/kalendarz.json).')
    }
    try { return odczytajUstawienia(JSON.parse(t)) } catch { throw new Error('Plik ustawień kalendarza jest uszkodzony (content/_panel/kalendarz.json).') }
}

function zapisz(u: UstawieniaKalendarza, wersja: number, korzen: string): UstawieniaKalendarza {
    if (wczytajUstawienia(korzen).wersja !== wersja) throw new KonfliktKalendarza()
    const po = { ...u, wersja: wersja + 1, klucz: u.klucz || randomBytes(32).toString('hex') }
    const p = plikUstawien(korzen), tmp = `${p}.${randomBytes(4).toString('hex')}.tmp`
    fs.mkdirSync(path.dirname(p), { recursive: true })
    fs.writeFileSync(/*turbopackIgnore: true*/ tmp, JSON.stringify(po, null, 1) + '\n', { mode: 0o640 })
    fs.renameSync(tmp, p)
    return po
}

// ---------- wskazania osób (żyjący, dodani, wyłączeni) ----------
const hmac = (klucz: string, t: string) => createHmac('sha256', klucz).update(t).digest('hex')
const odcisk = (klucz: string, o: Osoba) => hmac(klucz, `osoba:${normalizuj(o.imiona)}|${normalizuj(o.nazwisko)}|${zdarzenie(o, 'urodzenie')?.data ?? ''}`)

/**
 * Czy zapisane wskazanie nadal dotyczy tej samej osoby. W obrębie jednego importu identyfikator jest stały, więc poprawki w panelu
 * (data, nazwisko) niczego nie wstrzymują; po nowym imporcie musi się zgadzać imię, nazwisko i data urodzenia.
 */
export function wskazaniePewne(w: Wskazanie, o: Osoba | undefined, klucz: string, slad: string): boolean {
    return !!o && !!klucz && (w.import === slad || w.odcisk === odcisk(klucz, o))
}

const sladDrzewa = async () => (await sladImportu())?.data ?? ''

/** Wybór do obliczeń. Wstrzymane wskazania żyjących i dodanych nie działają; wyłączeni pozostają wyłączeni także przy wątpliwości. */
export function wyborZ(u: UstawieniaKalendarza, osoby: ReadonlyMap<string, Osoba>, slad: string): Wybor {
    const pewne = (L: Wskazanie[]) => new Set(L.filter((w) => wskazaniePewne(w, osoby.get(w.id), u.klucz, slad)).map((w) => w.id))
    return { rodzaje: u.rodzaje, osoba: u.osoba, zakres: u.zakres, zyjacy: pewne(u.zyjacy), dodane: pewne(u.dodane), wylaczone: new Set(u.wylaczone.map((w) => w.id)), pominiete: new Set(u.pominiete) }
}

export interface ZmianaUstawien {
    rodzaje: unknown; osoba: unknown; zakres: unknown
    zyjacy: unknown; dodane: unknown; wylaczone: unknown
    /** brak pola (karta panelu otwarta przed aktualizacją) – wykluczenia zostają bez zmian */
    pominiete?: unknown
    kregiZyjacych?: unknown
    /** wskazania wstrzymane po imporcie, które właściciel potwierdził w panelu */
    potwierdzone?: unknown
}
const listaId = (x: unknown): string[] => [...new Set((Array.isArray(x) ? x : []).map(idOsoby).filter((v): v is string => !!v))]

/** Ustawienia po zmianie z panelu. Wskazanie wstrzymane zostaje wstrzymane, dopóki nie ma go w `potwierdzone`. */
export function zastosujZmiane(stare: UstawieniaKalendarza, z: ZmianaUstawien, osoby: ReadonlyMap<string, Osoba>, slad: string): UstawieniaKalendarza {
    const klucz = stare.klucz || randomBytes(32).toString('hex'), potw = new Set(listaId(z.potwierdzone))
    const wskaz = (ids: unknown, byly: Wskazanie[]) => listaId(ids).flatMap((id): Wskazanie[] => {
        const byl = byly.find((w) => w.id === id), o = osoby.get(id)
        if (byl && !wskazaniePewne(byl, o, klucz, slad) && !potw.has(id)) return [byl]
        return o ? [{ id, odcisk: odcisk(klucz, o), import: slad }] : []
    })
    return {
        ...stare, klucz, rodzaje: poprawRodzaje(z.rodzaje), osoba: idOsoby(z.osoba), zakres: poprawZakres(z.zakres),
        zyjacy: wskaz(z.zyjacy, stare.zyjacy), dodane: wskaz(z.dodane, stare.dodane), wylaczone: wskaz(z.wylaczone, stare.wylaczone),
        pominiete: z.pominiete === undefined ? stare.pominiete : poprawPominiete(z.pominiete),
        kregiZyjacych: z.kregiZyjacych === undefined ? stare.kregiZyjacych : poprawKregiZyjacych(z.kregiZyjacych),
    }
}

export async function zapiszZmiane(z: ZmianaUstawien, wersja: number, korzen = process.cwd()): Promise<UstawieniaKalendarza> {
    const [s, slad] = await Promise.all([stanOsob(), sladDrzewa()])
    return zapisz(zastosujZmiane(wczytajUstawienia(korzen), z, s.drzewo.osoby, slad), wersja, korzen)
}

// ---------- adresy ----------
export const UZYTKOWNIK = 'kalendarz'
const skrotHasla = (h: string) => createHash('sha256').update(h).digest('hex')

/** Nowy adres albo nowe hasło do istniejącego (adres zostaje, poprzednie hasło przestaje działać). Hasło jest tylko w tym wyniku. */
export function nadajHaslo(k: Kalendarz, wersja: number, korzen = process.cwd()): { ustawienia: UstawieniaKalendarza; haslo: string } {
    const u = wczytajUstawienia(korzen), haslo = randomBytes(32).toString('base64url')
    const id = u.adresy[k]?.id ?? randomBytes(8).toString('hex')
    return { ustawienia: zapisz({ ...u, adresy: { ...u.adresy, [k]: { id, skrot: skrotHasla(haslo), utworzono: new Date().toISOString() } } }, wersja, korzen), haslo }
}
export function uniewaznijAdres(k: Kalendarz, wersja: number, korzen = process.cwd()): UstawieniaKalendarza {
    const u = wczytajUstawienia(korzen), adresy = { ...u.adresy }
    delete adresy[k]
    return zapisz({ ...u, adresy }, wersja, korzen)
}
export const adresPubliczny = (id: string) => `${ADRES_STRONY}/kalendarz/${id}.ics`

// Limit prób: 10 nieudanych w ciągu kwadransa z jednego adresu; potem 404 także dla dobrego hasła, aż okno minie.
const OKNO_MS = 15 * 60_000, MAKS_PROB = 10, MAKS_ADRESOW = 5000
const proby = new Map<string, number[]>()
function nieudane(ip: string, teraz: number): number[] {
    const L = (proby.get(ip) ?? []).filter((t) => teraz - t < OKNO_MS)
    if (L.length) proby.set(ip, L); else proby.delete(ip)
    return L
}
export const zablokowany = (ip: string, teraz = Date.now()) => nieudane(ip, teraz).length >= MAKS_PROB
export function zapiszNieudana(ip: string, teraz = Date.now()): void {
    if (proby.size >= MAKS_ADRESOW) for (const k of [...proby.keys()]) nieudane(k, teraz)
    if (proby.size >= MAKS_ADRESOW) proby.delete(proby.keys().next().value!)
    proby.set(ip, [...nieudane(ip, teraz), teraz])
}
export const wyczyscProby = () => proby.clear()

export type Dostep = { stan: 'ok'; kalendarz: Kalendarz } | { stan: 'haslo' } | { stan: 'brak' }

/** Kto pyta: adres istnieje i bez nagłówka – poproś o hasło (tego wymaga Home Assistant); złe hasło albo nieznany adres – brak. */
export function sprawdzDostep(u: Pick<UstawieniaKalendarza, 'adresy'>, id: string, naglowek: string | null): Dostep {
    const k = Object.keys(KALENDARZE).filter(jestKalendarzem).find((x) => u.adresy[x]?.id === id)
    if (!k) return { stan: 'brak' }
    if (!naglowek) return { stan: 'haslo' }
    const m = /^Basic +([A-Za-z0-9+/=_-]+)$/i.exec(naglowek.trim())
    const para = m ? Buffer.from(m[1], 'base64').toString('utf8') : '', i = para.indexOf(':')
    const podane = Buffer.from(skrotHasla(i < 0 ? '' : para.slice(i + 1)), 'hex'), dobre = Buffer.from(u.adresy[k]!.skrot, 'hex')
    return timingSafeEqual(podane, dobre) && para.slice(0, i) === UZYTKOWNIK ? { stan: 'ok', kalendarz: k } : { stan: 'brak' }
}

// ---------- plik i podgląd ----------
/** UID bez nazwiska: identyfikator osoby w drzewie zawiera imię i nazwisko, a rodziny zależy od kolejności w GEDCOM – stąd skrót z kluczem. */
export function uid(klucz: string, w: Pick<Wydarzenie, 'osoby' | 'rodzaj' | 'dnia' | 'data'>): string {
    const zwiazek = w.osoby.length > 1
    // związek: para osób i rok ślubu (dwa śluby tej samej pary to dwa wydarzenia)
    const kto = zwiazek ? `z-${hmac(klucz, `uid:${[...w.osoby].sort().join('+')}:${w.data.rok}`).slice(0, 16)}` : `o-${hmac(klucz, `uid:${w.osoby[0]}`).slice(0, 16)}`
    return `${kto}-${w.rodzaj}-${w.dnia.slice(0, 4)}@odniepamieci.pl`
}

/** Adres karty: publiczna z numerem – krótki /k/OS-…; inne widoczne dla bliskich – /osoby/<id>; „tylko ja” – nigdy. */
export function adresKarty(s: Pick<StanDrzewa, 'widocznosc'>, id: string, numer: (id: string) => string | null = (x) => numerKat('osoba', x)): string | null {
    const w = s.widocznosc(id)
    if (w === 'ja') return null
    const nr = w === 'publiczne' ? numer(id) : null
    return nr ? `${ADRES_STRONY}/k/${nr}` : `${ADRES_STRONY}/osoby/${encodeURIComponent(id)}`
}

export function zbudujPlik(s: StanDrzewa, u: UstawieniaKalendarza, w: Wybor, k: Kalendarz, teraz: Date, numer?: (id: string) => string | null): string {
    const dzis = dzisWPolsce(teraz)
    const L = wydarzenia(s, w, przesun(dzis, -DNI_WSTECZ), przesun(dzis, DNI_NAPRZOD), Number(dzis.slice(0, 4))).filter((x) => x.kalendarz === k)
    return plikIcs(L, { nazwa: KALENDARZE[k].nazwa, teraz, uid: (x) => uid(u.klucz, x), karta: (id) => adresKarty(s, id, numer) })
}

/** Gotowy plik dla adresu – liczony przy każdym pobraniu, więc zmiana w drzewie jest w nim od razu. */
export async function plikKalendarza(k: Kalendarz, teraz = new Date()): Promise<string> {
    const [s, slad] = await Promise.all([stanOsob(), sladDrzewa()])
    const u = wczytajUstawienia()
    return zbudujPlik(s, u, wyborZ(u, s.drzewo.osoby, slad), k, teraz)
}
