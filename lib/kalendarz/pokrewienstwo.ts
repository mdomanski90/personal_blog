// Pokrewieństwo względem jednej osoby: stopień (liczba kroków w drzewie) i nazwa po polsku. Czyste funkcje, bez dostępu do plików.
// Stopień: rodzic i dziecko 1, rodzeństwo i dziadkowie 2, wujostwo i pradziadkowie 3, kuzynostwo 4. Małżonek osoby odniesienia 1,
// małżonek krewnego – stopień krewnego + 1 (bez nazwy, żeby nie zgadywać „szwagra” i „powinowatych”).
import type { Osoba, Relacje } from '../osoby/model'
import { kragKrewnego, type Miejsce } from './kregi'

export interface Drzewko { osoby: Map<string, Pick<Osoba, 'id' | 'plec'>>; relacje: Map<string, Relacje> }
export interface Pokrewienstwo {
    stopien: number
    /** krótka nazwa do kalendarza („brat pradziadka”) albo null */
    nazwa: string | null
    /** pełniejszy opis do panelu, także dalszych krewnych i małżonków („wnuk brata pradziadka”, „żona stryja”) */
    opis: string
    krewny: boolean
    krag: Miejsce
}

export type MiejsceZOpisem = Miejsce & { opis: string }

const forma = (plec: Osoba['plec'] | undefined, m: string, k: string): string | null => (plec === 'M' ? m : plec === 'K' ? k : null)
const pra = (n: number) => 'pra'.repeat(Math.max(0, n))

/**
 * Dalekie pokolenia do czytania: „praprapraprababcia” → „4×prababcia” (życzenie właściciela 26.12). Liczba = ile razy „pra”, od trzech;
 * „prababcia” i „praprababcia” zostają słowami. Tylko na ekranie (panel, karta osoby) – pole „pokrewienstwo” w pliku kalendarza ma pełne słowo.
 */
export const skrocPra = (opis: string): string => opis.replace(/(?<!\p{L})(?:pra){3,}(?=dziad|bab|wnu)/gu, (p) => `${p.length / 3}×pra`)

const DOPELNIACZE: Record<string, string> = {
    ojciec: 'ojca', matka: 'matki', dziadek: 'dziadka', babcia: 'babci', syn: 'syna', córka: 'córki', wnuk: 'wnuka', wnuczka: 'wnuczki', brat: 'brata', siostra: 'siostry',
    bratanek: 'bratanka', bratanica: 'bratanicy', siostrzeniec: 'siostrzeńca', siostrzenica: 'siostrzenicy', stryj: 'stryja', wuj: 'wuja', ciotka: 'ciotki', kuzyn: 'kuzyna', kuzynka: 'kuzynki',
    mąż: 'męża', żona: 'żony', przyrodni: 'przyrodniego', przyrodnia: 'przyrodniej',
}
/** „brat pradziadka” → „brata pradziadka”, „brat przyrodni” → „brata przyrodniego”; dalsze słowa opisu są już w dopełniaczu. */
export function dopelniaczOpisu(opis: string): string {
    return opis.split(' ').map((s, i) => {
        const [, p, r] = /^((?:pra)*)(.+)$/.exec(s)!
        return (i === 0 || r.startsWith('przyrodni')) && DOPELNIACZE[r] ? p + DOPELNIACZE[r] : s
    }).join(' ')
}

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
/** Potomkowie osoby z liczbą pokoleń (sama osoba – 0), rodzicem, przez którego prowadzi droga, i dzieckiem osoby, od którego idzie gałąź. */
export function potomkowie(d: Drzewko, id: string, maks = Infinity): Map<string, { b: number; przez: string | null; galaz: string | null }> {
    const m = new Map<string, { b: number; przez: string | null; galaz: string | null }>([[id, { b: 0, przez: null, galaz: null }]])
    let warstwa = [id]
    for (let b = 1; warstwa.length && b <= maks; b++) {
        const nast: string[] = []
        for (const x of warstwa) for (const c of dzieciOsoby(d, x)) if (!m.has(c)) { m.set(c, { b, przez: x, galaz: b === 1 ? c : m.get(x)!.galaz }); nast.push(c) }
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
    const najblizsza = new Map<string, { a: number; b: number; wspolny: string; przez: string | null; galaz: string | null }>()
    for (const [wspolny, { a }] of [...gora].sort((x, y) => x[1].a - y[1].a))
        for (const [x, { b, przez, galaz }] of potomkowie(d, wspolny)) {
            const ist = najblizsza.get(x)
            if (!ist || a + b < ist.a + ist.b) najblizsza.set(x, { a, b, wspolny, przez, galaz })
        }
    const mojeRodzice = new Set(rodziceOsoby(d, ja))
    for (const [x, { a, b, wspolny, przez, galaz }] of najblizsza) {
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
        // dalsi: potomek czyjegoś rodzeństwa – „wnuk brata”, „córka siostry dziadka”
        let opis = nazwa
        if (!opis && a > 0 && b > 1) {
            const kto = b === 2 ? forma(p, 'syn', 'córka') : (() => { const s = forma(p, 'wnuk', 'wnuczka'); return s && pra(b - 3) + s })()
            const czyj = forma(plec(galaz), 'brata', 'siostry'), przodka = a === 1 ? '' : WSTEPNY_DOPELNIACZ(plec(gora.get(wspolny)?.przez), a - 1)
            if (kto && czyj && przodka !== null) opis = `${kto} ${czyj}${przodka && ` ${przodka}`}`
        }
        wyn.set(x, { stopien: a + b, nazwa, opis: a + b === 0 ? 'ta osoba' : opis ?? `spokrewnienie, stopień ${a + b}`, krewny: true, krag: { krag: kragKrewnego(a, b), malzonek: false } })
    }
    for (const x of [...wyn.keys()]) for (const m of malzonkowieOsoby(d, x)) {
        const s = x === ja ? 1 : wyn.get(x)!.stopien + 1
        const ist = wyn.get(m)
        if (ist && (ist.krewny || ist.stopien <= s)) continue
        const kto = forma(plec(m), 'mąż', 'żona'), krewnego = wyn.get(x)!.opis
        wyn.set(m, { stopien: s, nazwa: x === ja ? kto : null, opis: x === ja ? kto ?? 'małżonek' : krewnego.startsWith('spokrewnienie') ? 'w rodzinie przez małżeństwo' : `${kto ?? 'małżeństwo:'} ${dopelniaczOpisu(krewnego)}`, krewny: false, krag: x === ja ? { krag: 'malzonek', malzonek: false } : { krag: wyn.get(x)!.krag.krag, malzonek: true } })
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

/** Opis pary do panelu: „dziadkowie”, „brat pradziadka z żoną”, „kuzyn i siostra babci”; null – nikt z pary nie jest spokrewniony. */
export function opisPary(a: Pokrewienstwo | undefined, b: Pokrewienstwo | undefined): string | null {
    const para = nazwaPary(a, b)
    if (para) return para
    if (!a || !b) return (a ?? b)?.opis ?? null
    if (a.krewny && !b.krewny) return `${a.opis} z żoną`
    if (b.krewny && !a.krewny) return `${b.opis} z mężem`
    return `${a.opis} i ${b.opis}`
}

/**
 * Rodzice i rodzeństwo małżonka (z małżonkami rodzeństwa) – do kręgów i opisu w panelu. Osobno od pokrewienstwa(), żeby nie zmieniać
 * kolejności kartek ani pola „pokrewienstwo” w pliku kalendarza.
 */
export function rodzinaMalzonka(d: Drzewko, ja: string, znani: ReadonlyMap<string, Pokrewienstwo>): Map<string, { opis: string; krag: Miejsce }> {
    const wyn = new Map<string, { opis: string; krag: Miejsce }>()
    for (const m of malzonkowieOsoby(d, ja)) {
        const czyj = forma(d.osoby.get(m)?.plec, 'męża', 'żony') ?? 'małżonka'
        for (const [x, p] of pokrewienstwa(d, m)) {
            const krag = p.krag.krag === 'p1' && !p.krag.malzonek ? 'tesciowie' : p.krag.krag === 'r0' ? 'szwagrowie' : null
            if (krag && x !== ja && !znani.has(x) && !wyn.has(x)) wyn.set(x, { opis: `${p.opis} ${czyj}`, krag: { krag, malzonek: p.krag.malzonek } })
        }
    }
    return wyn
}

/** Kim jest `id` dla osoby `ja`: „brat dziadka”, „żona stryja”, „matka żony”; null – ta sama osoba, brak pokrewieństwa albo brak w drzewie. */
export const opisPokrewienstwa = (d: Drzewko, ja: string, id: string): string | null => (ja === id ? null : miejscaWKregach(d, ja).get(id)?.opis ?? null)

/** Miejsce w kręgach i opis wszystkich bliskich osoby `ja`. */
export function miejscaWKregach(d: Drzewko, ja: string): Map<string, MiejsceZOpisem> {
    const p = pokrewienstwa(d, ja)
    return new Map([...p, ...rodzinaMalzonka(d, ja, p)].map(([id, x]): [string, MiejsceZOpisem] => [id, { ...x.krag, opis: skrocPra(x.opis) }]))
}
