// Dawny zapis nazwiska żony (życzenie właściciela 26.12): „Anna z Kowalskich Nowaczuk” – imiona, ród w dopełniaczu, nazwisko męża.
// W drzewie żona ma nazwisko rodowe, a nazwisko męża wynika z rodziny (także gdy karta męża jest ukryta – decyzja 17.11, nazwiskaPoMezu).
// Odmiana tylko dla końcówek, które da się odmienić bez zgadywania; w innych przypadkach „Anna Nowaczuk z d. Mróz”.
import { formaZenskaNazwiska, nazwaOsoby, rdzenNazwiska, zdarzenie, type Drzewo, type Osoba, type Relacje } from './model'
import { normalizuj } from '../tekst'

const jednoSlowo = (n: string) => /^\p{Lu}\p{Ll}{2,}$/u.test(n)

/**
 * „Kowalski”/„Kowalska” → „Kowalskich”, „Nowaczuk” → „Nowaczuków”, „Zaremba” → „Zarembów”; null, gdy odmiana nie jest pewna.
 * `meskie` – to samo nazwisko w formie męskiej (ojca), rozstrzyga nazwiska na -na/-ła/-wa/-ta (Biała od Biały czy Malina).
 */
export function dopelniaczRodu(nazwisko: string, meskie?: string | null): string | null {
    const zOjca = !!meskie && rdzenNazwiska(meskie) === rdzenNazwiska(nazwisko)
    const n = (zOjca ? meskie! : nazwisko).trim()
    if (!jednoSlowo(n)) return null
    if (/(sk|ck|dzk)[ia]$/.test(n) || /zki$/.test(n)) return `${n.slice(0, -1)}ich`
    if (/(ow|ew|n|ł|iw|at)y$/.test(n)) return `${n.slice(0, -1)}ych`
    if (/a$/.test(n)) return !zOjca && /[nłwt]a$/.test(n) ? null : `${n.slice(0, -1)}ów`
    if (/[^i]o$/.test(n)) return `${n.slice(0, -1)}ów`
    if (/[eiouyąęó]$/.test(n)) return null
    // ruchome „e” i wymiana głosek: pewne tylko -ek i -iec
    if (/[^ei]ek$/.test(n)) return `${n.slice(0, -2)}ków`
    if (/[^scz]iec$/.test(n)) return `${n.slice(0, -3)}ców`
    if (/(ek|ec|eł|oł|ół|el|eń|ier|ów|ew|ąb|ęb)$/.test(n) || /ó[^aeiouyąęó]$/.test(n)) return null
    const miekkie = /dź$/.test(n) ? `${n.slice(0, -2)}dzi` : n.replace(/ń$/, 'ni').replace(/ś$/, 'si').replace(/ć$/, 'ci').replace(/ź$/, 'zi')
    return `${miekkie}ów`
}

export interface DrzewoNazwisk { drzewo: Drzewo; relacje: Map<string, Relacje> }

/** Nazwisko ostatniego męża w formie żeńskiej (Kowalski → Kowalska, Nowaczuk bez zmian). Kolejność: data ślubu, potem kolejność rodzin. */
function nazwiskoMeza(s: DrzewoNazwisk, o: Osoba): string | null {
    let wyn: { nazwisko: string; kiedy: string } | null = null
    for (const f of s.relacje.get(o.id)?.malzenstwa ?? []) {
        const maz = f.zona === o.id && f.maz ? s.drzewo.osoby.get(f.maz)?.nazwisko.trim() : ''
        if (!maz || !/^\p{L}/u.test(maz)) continue
        const kiedy = /\d{4}(-\d\d)?(-\d\d)?/.exec(zdarzenie(f, 'slub')?.data ?? '')?.[0] ?? ''
        if (!wyn || kiedy >= wyn.kiedy) wyn = { nazwisko: formaZenskaNazwiska(maz), kiedy }
    }
    return wyn?.nazwisko ?? null
}

/** Nazwa osoby do kalendarza: żona – „Anna z Kowalskich Nowaczuk”, pozostali – jak na karcie. */
export function nazwaZRodem(s: DrzewoNazwisk, o: Osoba): string {
    const zwykla = nazwaOsoby(o).replace(/\s+/g, ' ').trim()
    const maz = o.plec === 'K' ? nazwiskoMeza(s, o) : null, imiona = o.imiona.replace(/\s+/g, ' ').trim(), rod = o.nazwisko.trim()
    // to samo nazwisko albo zapis z dwoma członami („Kowalska Nowaczuk”) – bez zmian, żeby niczego nie dopisywać
    if (!maz || !imiona || normalizuj(rod) === normalizuj(maz) || /\s/.test(rod)) return zwykla
    if (!/^\p{L}/u.test(rod)) return `${imiona} ${maz}`
    const ojciec = (s.relacje.get(o.id)?.rodzice ?? []).map((f) => (f.maz ? s.drzewo.osoby.get(f.maz)?.nazwisko : null)).find(Boolean)
    const dop = dopelniaczRodu(rod, ojciec)
    return dop ? `${imiona} z ${dop} ${maz}` : `${imiona} ${maz} z d. ${rod}`
}
