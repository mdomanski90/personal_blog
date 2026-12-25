// Warsztat (25.12, decyzja 4): źródła przy zdarzeniu i przy osobie. Format bez zmian (Cytat, Zrodlo w lib/osoby/model.ts):
// materiał z naszego archiwum = cytat z adresem „/archiwum/<id>” w polu `www`; książka, akt, strona, relacja = wpis w _zrodla.json.
// Tytułu materiału nie zapisujemy w cytacie – strona dobiera go przy pokazywaniu, z uwzględnieniem widoczności materiału.
import type { Cytat, Osoba, Zdarzenie, Zrodlo } from './model'
import { RODZAJE_ZDARZEN } from './model'

/** Przedrostek źródeł dodanych w panelu – import drzewa ich nie usuwa. */
export const PRZEDROSTEK_ZRODLA = 'zr-'

export const adresMaterialu = (id: string) => `/archiwum/${id}`
/** Identyfikator materiału z cytatu albo null. */
export const materialCytatu = (c: Cytat): string | null => /^\/archiwum\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(c.www ?? '')?.[1] ?? null
/** Adres, który wolno pokazać jako odnośnik (tylko http/https). */
export function bezpiecznyAdres(www: string | undefined): string | null {
    if (!www || !/^https?:\/\//i.test(www.trim())) return null
    try { return new URL(www.trim()).href } catch { return null }
}

/** Adres wpisany ręcznie → do zapisu; „www.…” dostaje https, nieczytelny – null. */
export function adresZPola(t: string): string | null {
    const s = t.trim()
    return bezpiecznyAdres(/^[a-z]+:/i.test(s) ? s : `https://${s}`)
}

/** Źródło dodane w panelu: „autor, tytuł, wydawca”; z importu – sam tytuł, jak dotąd na stronie. */
export const nazwaZrodla = (z: Zrodlo | undefined): string => (!z ? 'źródło' : z.id.startsWith(PRZEDROSTEK_ZRODLA) ? [z.autor, z.tytul, z.wydawca].filter(Boolean).join(', ') : z.tytul)

export interface OpisCytatu { tytul: string; dopisek: string; material: string | null }
export function opisCytatu(c: Cytat, zrodla: Record<string, Zrodlo>, nazwyMaterialow: Record<string, string>): OpisCytatu {
    const m = materialCytatu(c), z = c.zrodlo ? zrodla[c.zrodlo] : undefined
    return { tytul: m ? nazwyMaterialow[m] ?? 'materiał z archiwum (niedostępny)' : nazwaZrodla(z), dopisek: c.strona ?? '', material: m }
}

const klucz = (c: Cytat) => JSON.stringify([c.zrodlo ?? '', c.strona ?? '', c.apid ?? '', c.www ?? ''])
/** Dodaje cytat, jeżeli nie ma już takiego samego. */
export const dodajCytat = (l: Cytat[] | undefined, c: Cytat): Cytat[] => ((l ?? []).some((x) => klucz(x) === klucz(c)) ? l! : [...(l ?? []), c])

export const nazwaZdarzenia = (z: Pick<Zdarzenie, 'rodzaj' | 'nazwa'>) => (z.rodzaj === 'inne' ? z.nazwa || 'zdarzenie' : RODZAJE_ZDARZEN[z.rodzaj])

/** Źródła całej karty bez powtórzeń, z miejscami użycia („urodzenie, zgon”). */
export function zrodlaKarty(o: Pick<Osoba, 'cytaty' | 'zdarzenia'>, sluby: Zdarzenie[]): { cytat: Cytat; uzyte: string[] }[] {
    const m = new Map<string, { cytat: Cytat; uzyte: string[] }>()
    const wpisz = (l: Cytat[] | undefined, gdzie: string) => {
        for (const c of l ?? []) {
            const w = m.get(klucz(c)) ?? { cytat: c, uzyte: [] }
            if (!w.uzyte.includes(gdzie)) w.uzyte.push(gdzie)
            m.set(klucz(c), w)
        }
    }
    wpisz(o.cytaty, 'cała karta')
    for (const z of [...o.zdarzenia, ...sluby]) wpisz(z.cytaty, nazwaZdarzenia(z))
    return [...m.values()]
}
