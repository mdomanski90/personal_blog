// Pokrewieństwo względem jednej osoby: stopień (liczba kroków w drzewie) i nazwa po polsku. Czyste funkcje, bez dostępu do plików.
// Stopień: rodzic i dziecko 1, rodzeństwo i dziadkowie 2, wujostwo i pradziadkowie 3, kuzynostwo 4. Małżonek osoby odniesienia 1,
// małżonek krewnego – stopień krewnego + 1 (bez nazwy, żeby nie zgadywać „szwagra” i „powinowatych”).
import type { Osoba, Relacje } from '../osoby/model'

export interface Drzewko { osoby: Map<string, Pick<Osoba, 'id' | 'plec'>>; relacje: Map<string, Relacje> }
export interface Pokrewienstwo { stopien: number; nazwa: string | null; krewny: boolean }

const forma = (plec: Osoba['plec'] | undefined, m: string, k: string): string | null => (plec === 'M' ? m : plec === 'K' ? k : null)
const pra = (n: number) => 'pra'.repeat(Math.max(0, n))

function rodziceOsoby(d: Drzewko, id: string): string[] {
    const wyn = new Set<string>()
    for (const f of d.relacje.get(id)?.rodzice ?? []) for (const r of [f.maz, f.zona]) if (r && d.osoby.has(r)) wyn.add(r)
    return [...wyn]
}
function dzieciOsoby(d: Drzewko, id: string): string[] {
    return [...new Set((d.relacje.get(id)?.malzenstwa ?? []).flatMap((f) => f.dzieci))].filter((x) => d.osoby.has(x))
}
export function malzonkowieOsoby(d: Drzewko, id: string): string[] {
    return [...new Set((d.relacje.get(id)?.malzenstwa ?? []).map((f) => (f.maz === id ? f.zona : f.maz)))].filter((x): x is string => !!x && d.osoby.has(x))
}

/** Przodkowie osoby z liczbą pokoleń (sama osoba – 0) i dzieckiem, przez które prowadzi droga. */
export function przodkowie(d: Drzewko, id: string, maks = Infinity): Map<string, { a: number; przez: string | null }> {
    const m = new Map<string, { a: number; przez: string | null }>([[id, { a: 0, przez: null }]])
    let warstwa = [id]
    for (let a = 1; warstwa.length && a <= maks; a++) {
        const nast: string[] = []
        for (const x of warstwa) for (const r of rodziceOsoby(d, x)) if (!m.has(r)) { m.set(r, { a, przez: x }); nast.push(r) }
        warstwa = nast
    }
    return m
}
/** Potomkowie osoby z liczbą pokoleń (sama osoba – 0) i rodzicem, przez którego prowadzi droga. */
export function potomkowie(d: Drzewko, id: string, maks = Infinity): Map<string, { b: number; przez: string | null }> {
    const m = new Map<string, { b: number; przez: string | null }>([[id, { b: 0, przez: null }]])
    let warstwa = [id]
    for (let b = 1; warstwa.length && b <= maks; b++) {
        const nast: string[] = []
        for (const x of warstwa) for (const c of dzieciOsoby(d, x)) if (!m.has(c)) { m.set(c, { b, przez: x }); nast.push(c) }
        warstwa = nast
    }
    return m
}

const WSTEPNY_DOPELNIACZ = (plec: Osoba['plec'] | undefined, a: number): string | null =>
    a === 1 ? forma(plec, 'ojca', 'matki') : (() => { const s = forma(plec, 'dziadka', 'babci'); return s && pra(a - 2) + s })()

/** Pokrewieństwo wszystkich spokrewnionych i ich małżonków względem osoby `ja`. */
export function pokrewienstwa(d: Drzewko, ja: string): Map<string, Pokrewienstwo> {
    const wyn = new Map<string, Pokrewienstwo>()
    if (!d.osoby.has(ja)) return wyn
    const plec = (x: string | null | undefined) => (x ? d.osoby.get(x)?.plec : undefined)
    const gora = przodkowie(d, ja)
    const najblizsza = new Map<string, { a: number; b: number; wspolny: string; przez: string | null }>()
    for (const [wspolny, { a }] of [...gora].sort((x, y) => x[1].a - y[1].a))
        for (const [x, { b, przez }] of potomkowie(d, wspolny)) {
            const ist = najblizsza.get(x)
            if (!ist || a + b < ist.a + ist.b) najblizsza.set(x, { a, b, wspolny, przez })
        }
    const mojeRodzice = new Set(rodziceOsoby(d, ja))
    for (const [x, { a, b, wspolny, przez }] of najblizsza) {
        const p = plec(x)
        let nazwa: string | null = null
        if (a + b === 0) nazwa = null
        else if (b === 0) nazwa = a === 1 ? forma(p, 'ojciec', 'matka') : (() => { const s = forma(p, 'dziadek', 'babcia'); return s && pra(a - 2) + s })()
        else if (a === 0) nazwa = b === 1 ? forma(p, 'syn', 'córka') : (() => { const s = forma(p, 'wnuk', 'wnuczka'); return s && pra(b - 2) + s })()
        else if (a === 1 && b === 1) {
            const jego = rodziceOsoby(d, x)
            // wspólny tylko jeden rodzic, a drugi u obojga jest znany i inny – rodzeństwo przyrodnie
            const przyrodnie = jego.length === 2 && mojeRodzice.size === 2 && jego.filter((r) => mojeRodzice.has(r)).length === 1
            nazwa = przyrodnie ? forma(p, 'brat przyrodni', 'siostra przyrodnia') : forma(p, 'brat', 'siostra')
        } else if (a === 1 && b === 2) {
            const r = plec(przez)
            nazwa = r === 'M' ? forma(p, 'bratanek', 'bratanica') : r === 'K' ? forma(p, 'siostrzeniec', 'siostrzenica') : null
        } else if (a === 2 && b === 1) {
            const r = plec(gora.get(wspolny)?.przez)
            nazwa = p === 'K' ? 'ciotka' : p === 'M' ? (r === 'M' ? 'stryj' : r === 'K' ? 'wuj' : null) : null
        } else if (a === 2 && b === 2) nazwa = forma(p, 'kuzyn', 'kuzynka')
        else if (b === 1) {
            // rodzeństwo dalszego przodka: „brat pradziadka”, „siostra babci”
            const kto = forma(p, 'brat', 'siostra'), czyj = WSTEPNY_DOPELNIACZ(plec(gora.get(wspolny)?.przez), a - 1)
            nazwa = kto && czyj ? `${kto} ${czyj}` : null
        }
        wyn.set(x, { stopien: a + b, nazwa, krewny: true })
    }
    for (const x of [...wyn.keys()]) for (const m of malzonkowieOsoby(d, x)) {
        const s = x === ja ? 1 : wyn.get(x)!.stopien + 1
        const ist = wyn.get(m)
        if (ist && (ist.krewny || ist.stopien <= s)) continue
        wyn.set(m, { stopien: s, nazwa: x === ja ? forma(plec(m), 'mąż', 'żona') : null, krewny: false })
    }
    return wyn
}

/** Nazwa pary małżeńskiej, gdy oboje są przodkami w tym samym pokoleniu: „rodzice”, „dziadkowie”, „pradziadkowie”; inaczej null. */
export function nazwaPary(a: Pokrewienstwo | undefined, b: Pokrewienstwo | undefined): string | null {
    const poziom = (p: Pokrewienstwo | undefined): number | null => {
        if (!p?.krewny || !p.nazwa) return null
        if (p.nazwa === 'ojciec' || p.nazwa === 'matka') return 1
        const m = /^((?:pra)*)(?:dziadek|babcia)$/.exec(p.nazwa)
        return m ? 2 + m[1].length / 3 : null
    }
    const x = poziom(a), y = poziom(b)
    return x == null || x !== y ? null : x === 1 ? 'rodzice' : `${pra(x - 2)}dziadkowie`
}
