// Warsztat (decyzja 25.12): łączenie dwóch wersji tej samej pozycji – mojej (szkic) i zapisanej w międzyczasie przez kogoś innego –
// względem wspólnego początku. Pola zmienione tylko po jednej stronie łączą się same; zmienione po obu stronach i różne – konflikt
// do wyboru w oknie „porównaj” (do czasu wyboru zostaje moja wersja). Bez fs – działa w przeglądarce i w testach.

/** Miejsce różnicy: nazwy pól, a w listach pozycji z identyfikatorem – „#<id>”. */
export type Sciezka = string[]
export interface Roznica { sciezka: Sciezka; moje: unknown; ich: unknown }

const obiekt = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
type ZId = { id: string }
const zId = (x: unknown): x is ZId[] => Array.isArray(x) && x.every((y) => obiekt(y) && typeof y.id === 'string' && !!y.id)
const teksty = (x: unknown): x is string[] => Array.isArray(x) && x.every((y) => typeof y === 'string')

/** Równość danych JSON: kolejność kluczy bez znaczenia, klucz z `undefined` = brak klucza. */
export function rowne(a: unknown, b: unknown): boolean {
    if (a === b) return true
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => rowne(x, b[i]))
    if (!obiekt(a) || !obiekt(b)) return false
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!rowne(a[k], b[k])) return false
    return true
}

const bezBrakow = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))

function scal(baza: unknown, moje: unknown, ich: unknown, sciezka: Sciezka, roznice: Roznica[], calosci: readonly string[]): unknown {
    if (rowne(moje, ich) || rowne(ich, baza)) return moje
    if (rowne(moje, baza)) return ich
    const calosc = calosci.includes(sciezka.at(-1) ?? '')
    if (!calosc && obiekt(moje) && obiekt(ich)) {
        const b = obiekt(baza) ? baza : {}
        return bezBrakow(Object.fromEntries([...new Set([...Object.keys(moje), ...Object.keys(ich)])].map((k) => [k, scal(b[k], moje[k], ich[k], [...sciezka, k], roznice, calosci)])))
    }
    // pusta lista pasuje do obu rodzajów list – rozstrzyga ta, która ma pozycje
    if (!calosc && Array.isArray(moje) && Array.isArray(ich)) {
        const b = Array.isArray(baza) ? baza : []
        if (zId(moje) && zId(ich) && zId(b)) return scalPozycje(b, moje, ich, sciezka, roznice, calosci)
        if (teksty(moje) && teksty(ich) && teksty(b)) return [...moje.filter((x) => ich.includes(x) || !b.includes(x)), ...ich.filter((x) => !b.includes(x) && !moje.includes(x))]
    }
    roznice.push({ sciezka, moje, ich })
    return moje
}

function scalPozycje(baza: ZId[], moje: ZId[], ich: ZId[], sciezka: Sciezka, roznice: Roznica[], calosci: readonly string[]): ZId[] {
    const mapa = (l: ZId[]) => new Map(l.map((x) => [x.id, x]))
    const B = mapa(baza), M = mapa(moje), I = mapa(ich)
    const wspolna = (l: ZId[]) => l.map((x) => x.id).filter((id) => B.has(id) && M.has(id) && I.has(id)).join()
    // kolejność: moja, chyba że zmienił ją tylko ktoś inny
    const wzor = wspolna(moje) === wspolna(baza) && wspolna(ich) !== wspolna(baza) ? [...ich, ...moje] : [...moje, ...ich]
    const wynik: ZId[] = []
    for (const id of new Set(wzor.map((x) => x.id))) {
        const b = B.get(id), m = M.get(id), i = I.get(id), s = [...sciezka, `#${id}`]
        if (m && i) wynik.push(scal(b, m, i, s, roznice, calosci) as ZId)
        else if (!b) wynik.push((m ?? i)!) // dodane po jednej stronie
        else if (m && !rowne(m, b)) { roznice.push({ sciezka: s, moje: m, ich: undefined }); wynik.push(m) } // oni usunęli, ja zmieniłem
        else if (i && !rowne(i, b)) roznice.push({ sciezka: s, moje: undefined, ich: i }) // ja usunąłem, oni zmienili
    }
    return wynik
}

/** `calosci` – pola, których nie wolno składać z dwóch wersji (np. położenie grobu: x od jednej osoby, y od drugiej). */
export function scal3<T>(baza: T, moje: T, ich: T, calosci: readonly string[] = []): { wynik: T; roznice: Roznica[] } {
    const roznice: Roznica[] = []
    return { wynik: scal(baza, moje, ich, [], roznice, calosci) as T, roznice }
}

/** Dane z wartością wstawioną w miejscu `sciezka` (undefined – pole albo pozycja znika). */
export function wstaw<T>(dane: T, sciezka: Sciezka, wartosc: unknown): T {
    if (!sciezka.length) return wartosc as T
    const [k, ...reszta] = sciezka
    if (k.startsWith('#')) {
        const l = (Array.isArray(dane) ? dane : []) as ZId[], id = k.slice(1), jest = l.some((x) => x.id === id)
        const nowa = wstaw(l.find((x) => x.id === id) as unknown, reszta, wartosc)
        if (nowa === undefined) return l.filter((x) => x.id !== id) as T
        return (jest ? l.map((x) => (x.id === id ? nowa : x)) : [...l, nowa]) as T
    }
    const o = (obiekt(dane) ? dane : {}) as Record<string, unknown>
    return bezBrakow({ ...o, [k]: wstaw(o[k], reszta, wartosc) }) as T
}
