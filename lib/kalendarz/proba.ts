// Drzewo syntetyczne do testów kalendarza – wszystkie osoby zmyślone.
import { indeksRelacji, poprawOsobe, poprawRodzine, szacowaneLata, widocznoscOsoby, type Drzewo, type Osoba, type Rodzina, type Zdarzenie } from '../osoby/model'
import type { StanDrzewa, Wybor } from './wydarzenia'
import { domyslne } from './ustawienia'

type Opcje = { ur?: string; zm?: string | true; chrzest?: string; pogrzeb?: string; w?: Osoba['widocznosc']; zyje?: Osoba['zyje'] }
export function osoba(id: string, imiona: string, nazwisko: string, plec: Osoba['plec'], o: Opcje = {}): Osoba {
    const z: Zdarzenie[] = []
    if (o.ur) z.push({ id: 'u', rodzaj: 'urodzenie', data: o.ur })
    if (o.chrzest) z.push({ id: 'c', rodzaj: 'chrzest', data: o.chrzest })
    if (o.zm) z.push({ id: 'z', rodzaj: 'zgon', ...(o.zm === true ? {} : { data: o.zm }) })
    if (o.pogrzeb) z.push({ id: 'p', rodzaj: 'pogrzeb', data: o.pogrzeb })
    return poprawOsobe({ id, imiona, nazwisko, plec, zdarzenia: z, widocznosc: o.w ?? 'auto', zyje: o.zyje ?? 'auto', wersja: 1 })
}
export function rodzina(id: string, maz: string | undefined, zona: string | undefined, dzieci: string[] = [], slub?: string, rozwod = false): Rodzina {
    return poprawRodzine({ id, maz, zona, dzieci, wersja: 1, zdarzenia: [...(slub ? [{ id: 's', rodzaj: 'slub' as const, data: slub }] : []), ...(rozwod ? [{ id: 'r', rodzaj: 'rozwod' as const }] : [])] })
}
export function stan(osoby: Osoba[], rodziny: Rodzina[] = [], rok = 2026): StanDrzewa {
    const drzewo: Drzewo = { osoby: new Map(osoby.map((o) => [o.id, o])), rodziny: new Map(rodziny.map((f) => [f.id, f])), zrodla: new Map() }
    const relacje = indeksRelacji(drzewo), lata = szacowaneLata(drzewo, relacje)
    return { drzewo, relacje, lata, widocznosc: (id) => (drzewo.osoby.has(id) ? widocznoscOsoby(drzewo.osoby.get(id)!, lata.get(id), rok) : 'ja') }
}
export const wybor = (z: Partial<Omit<Wybor, 'dodane' | 'wylaczone' | 'zyjacy' | 'pominiete'>> & { dodane?: string[]; wylaczone?: string[]; zyjacy?: string[]; pominiete?: string[] } = {}): Wybor => {
    const d = domyslne()
    return { rodzaje: z.rodzaje ?? d.rodzaje, osoba: z.osoba ?? null, zakres: z.zakres ?? d.zakres, dodane: new Set(z.dodane), wylaczone: new Set(z.wylaczone), zyjacy: new Set(z.zyjacy), pominiete: new Set(z.pominiete) }
}

/** Rodzina zmyślona: ja (Adam) z rodzicami, dziadkami, pradziadkami, rodzeństwem, wujostwem i kuzynostwem. */
export function drzewoPrzykladowe(): StanDrzewa {
    return stan([
        osoba('ja', 'Adam', 'Przykładowy', 'M', { ur: '1986-04-10' }),
        osoba('zona', 'Ewa', 'Testowa', 'K', { ur: '1988-05-05' }),
        osoba('syn', 'Staś', 'Przykładowy', 'M', { ur: '2015-06-01' }),
        osoba('siostra', 'Anna', 'Przykładowa', 'K', { ur: '1987-01-15' }),
        osoba('siostrzenica', 'Lena', 'Wzorowa', 'K', { ur: '2012-07-07' }),
        osoba('ojciec', 'Marek', 'Przykładowy', 'M', { ur: '1958-02-02', zm: '2020-01-15' }),
        osoba('matka', 'Teresa', 'Wzorcowa', 'K', { ur: '1960-03-03' }),
        osoba('stryj', 'Tadeusz', 'Przykładowy', 'M', { ur: '1955-01-15', zm: '1989-01-15' }),
        osoba('kuzyn', 'Piotr', 'Przykładowy', 'M', { ur: '1984-03-10' }),
        osoba('dziadek', 'Jan', 'Przykładowy', 'M', { ur: '1928-08-08', zm: '1999-09-09' }),
        osoba('babcia', 'Zofia', 'Testowa', 'K', { ur: '1930-10-10', zm: '1998-11-11' }),
        osoba('pradziadek', 'Józef', 'Przykładowy', 'M', { ur: '1906-12-26', zm: '1981-03-04' }),
        osoba('prababcia', 'Maria', 'Wzorcowa', 'K', { ur: '1908-02-29', zm: '1994-04-04' }),
        osoba('siostra-dziadka', 'Helena', 'Przykładowa', 'K', { ur: '1932-01-15', zm: '1990-01-15' }),
        osoba('obcy', 'Karol', 'Niespokrewniony', 'M', { ur: '1900-06-06', zm: '1970-07-07' }),
    ], [
        rodzina('r1', 'ojciec', 'matka', ['ja', 'siostra'], '1983-06-18'),
        rodzina('r2', 'dziadek', 'babcia', ['ojciec', 'stryj'], '1952-01-15'),
        rodzina('r3', 'pradziadek', 'prababcia', ['dziadek', 'siostra-dziadka'], '1927-02-20'),
        rodzina('r4', 'stryj', undefined, ['kuzyn']),
        rodzina('r5', 'ja', 'zona', ['syn'], '2012-06-16'),
        rodzina('r6', undefined, 'siostra', ['siostrzenica']),
    ])
}
