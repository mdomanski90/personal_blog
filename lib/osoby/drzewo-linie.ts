// Linie drzewa (życzenie właściciela 25.12: „żeby te linie, które się przecinają czy na siebie nachodzą, były łatwo rozróżnialne”).
// Każda rodzina ma swoją linię: od pary w dół do poziomej szyny i dalej do dzieci. Zasady:
//  1. szyny, które zachodzą na siebie w poziomie, leżą na osobnych torach – nigdy jedna na drugiej; odstęp rzędów rośnie, gdy torów jest więcej;
//  2. kolejność torów wybierana tak, żeby przecięć było jak najmniej;
//  3. pion nie biegnie po pionie innej rodziny – wejście do karty dziecka przesuwa się wtedy o kilka punktów w bok;
//  4. tam, gdzie przecięcie zostaje, szyna ma przerwę (linia pionowa „przechodzi górą”);
//  5. rodziny w tym samym odstępie między rzędami mają różne kolory; gdy jest tam tylko jedna, linia zostaje szara.
// Czysta geometria bez Markdoc i danych osób – test drzewo-linie.test.ts.

export const TOR = 8
const PRZERWA = 5, LUK = 6, BLISKO = 9, OBOK = 10
/** ile kolorów linii (klasy dr-lk-1…dr-lk-7 w globals.css) */
export const KOLOROW = 7

/** Zejście jednej rodziny w odstępie pod rzędem r: pion od pary (sx; bez pary nad dziećmi – `pien` false) i środki kart dzieci. */
export interface Zejscie { f: string; r: number; sx: number; pien: boolean; dzieci: number[] }
export interface UlozoneZejscie extends Zejscie {
    /** tor szyny, od góry; prosta kreska do jednego dziecka nie potrzebuje toru */
    tor: number
    prosta: boolean
    /** gdzie linia wchodzi w kartę dziecka (zwykle środek) */
    wejscia: number[]
    a: number
    b: number
}

/** Tory i wejścia dla wszystkich rodzin w jednym odstępie między rzędami. */
export function ulozTory(zej: Zejscie[]): { zejscia: UlozoneZejscie[]; torow: number } {
    const pnie = zej.filter((z) => z.pien).map((z) => ({ f: z.f, x: z.sx }))
    const zajete: number[] = zej.flatMap((z) => z.dzieci)
    const U: UlozoneZejscie[] = zej.map((z) => {
        const obcyPien = (x: number) => pnie.some((p) => p.f !== z.f && Math.abs(p.x - x) < BLISKO)
        const wejscia = z.dzieci.map((c) => {
            // dziecko prawie pod parą – prosta kreska zamiast drobnego uskoku
            const x = z.pien && Math.abs(c - z.sx) <= 14 ? z.sx : c
            if (!obcyPien(x)) return x
            const wolne = [12, -12, 20, -20, 28, -28].map((d) => c + d).find((q) => !obcyPien(q) && !zajete.some((w) => w !== c && Math.abs(w - q) < BLISKO))
            return wolne ?? x
        })
        const xs = [...(z.pien ? [z.sx] : []), ...wejscia]
        const a = Math.min(...xs), b = Math.max(...xs)
        return { ...z, wejscia, a, b, prosta: b - a < 0.5, tor: 0 }
    })
    const szyny = U.filter((z) => !z.prosta)
    /** ile przecięć między dwiema rodzinami, gdy x leży wyżej niż y */
    const przeciec = (x: UlozoneZejscie, y: UlozoneZejscie) =>
        (y.pien && x.a < y.sx && y.sx < x.b ? 1 : 0) + x.wejscia.filter((c) => y.a < c && c < y.b).length
    const kol = [...szyny].sort((x, y) => x.a - y.a || x.b - y.b)
    for (let i = 0, zmiana = true; zmiana && i < kol.length; i++) {
        zmiana = false
        for (let j = 0; j < kol.length; j++) {
            // najlepsze miejsce dla rodziny j wśród pozostałych: koszt liczony przyrostowo od samej góry
            const x = kol[j], reszta = kol.filter((q) => q !== x)
            let koszt = reszta.reduce((s, q) => s + przeciec(x, q), 0), naj = koszt, gdzie = 0
            const koszty = [koszt]
            reszta.forEach((q, k) => { koszt += przeciec(q, x) - przeciec(x, q); koszty.push(koszt); if (koszt < naj) { naj = koszt; gdzie = k + 1 } })
            if (naj < koszty[j]) { reszta.splice(gdzie, 0, x); kol.splice(0, kol.length, ...reszta); zmiana = true }
        }
    }
    let torow = szyny.length ? 1 : 0
    kol.forEach((x, i) => {
        for (const w of kol.slice(0, i)) if (w.a - OBOK <= x.b && w.b + OBOK >= x.a) x.tor = Math.max(x.tor, w.tor + 1)
        torow = Math.max(torow, x.tor + 1)
    })
    return { zejscia: U, torow }
}

/** Kolory rodzin 1…KOLOROW; 0 = szary (jedyna rodzina w odstępie). Sąsiadki – blisko siebie w odstępie albo przez wspólną osobę – różne. */
export function kolory(odstepy: UlozoneZejscie[][], wspolne: (f: string) => string[]): Map<string, number> {
    const wyn = new Map<string, number>(), uzyte = new Array<number>(KOLOROW + 1).fill(0)
    for (const zej of odstepy) {
        if (zej.length === 1) { if (!wyn.has(zej[0].f)) wyn.set(zej[0].f, 0); continue }
        for (const z of [...zej].sort((x, y) => x.a - y.a)) {
            if (wyn.has(z.f)) continue
            const odl = (q: UlozoneZejscie) => Math.max(0, q.a - z.b, z.a - q.b)
            const blisko = zej.filter((q) => q !== z && wyn.has(q.f)).sort((p, q) => odl(p) - odl(q)).slice(0, KOLOROW - 2).map((q) => wyn.get(q.f)!)
            const zle = new Set([...blisko, ...wspolne(z.f).map((f) => wyn.get(f) ?? 0)])
            const k = Array.from({ length: KOLOROW }, (_, i) => i + 1).sort((p, q) => Number(zle.has(p)) - Number(zle.has(q)) || uzyte[p] - uzyte[q] || p - q)[0]
            wyn.set(z.f, k)
            uzyte[k]++
        }
    }
    return wyn
}

const l = (x: number) => String(Math.round(x * 10) / 10)

/** Kreska jednej rodziny: pion pary, szyna z zaokrąglonymi końcami i przerwami w miejscach przecięć, piony do dzieci. */
export function sciezka(z: UlozoneZejscie, o: { x: (x: number) => number; gora: number; tor: (t: number) => number; dol: number; obce: UlozoneZejscie[] }): string {
    const X = (x: number) => l(o.x(x))
    if (z.prosta) return z.pien ? `M${X(z.sx)} ${l(o.gora)}V${l(o.dol)}` : ''
    const y = o.tor(z.tor), R = Math.min(LUK, (z.b - z.a) / 2), c: string[] = []
    // róg zaokrąglony tylko tam, gdzie z końca szyny wychodzi jeden pion; gdy pion pary schodzi prosto do dziecka – zwykłe rozgałęzienie
    const rog = (x: number) => (x === z.a || x === z.b) && !(z.pien && x === z.sx && z.wejscia.includes(x))
    const wBok = (x: number) => (x === z.a ? x + R : x - R)
    if (z.pien) c.push(rog(z.sx) ? `M${X(z.sx)} ${l(o.gora)}V${l(y - R)}Q${X(z.sx)} ${l(y)} ${X(wBok(z.sx))} ${l(y)}` : `M${X(z.sx)} ${l(o.gora)}V${l(y)}`)
    for (const w of new Set(z.wejscia)) c.push(rog(w) ? `M${X(wBok(w))} ${l(y)}Q${X(w)} ${l(y)} ${X(w)} ${l(y + R)}V${l(o.dol)}` : `M${X(w)} ${l(y)}V${l(o.dol)}`)
    // miejsca, w których pion innej rodziny przechodzi przez szynę
    const pionyObce = o.obce.flatMap((q) => q.prosta ? [q.sx] : [...(q.pien && q.tor > z.tor ? [q.sx] : []), ...(q.tor < z.tor ? q.wejscia : [])])
    const ciecia = [...new Set(pionyObce)].filter((x) => x > z.a && x < z.b).sort((p, q) => p - q)
    let od = rog(z.a) ? z.a + R : z.a
    const koniec = rog(z.b) ? z.b - R : z.b
    for (const x of ciecia) {
        if (x - PRZERWA > od) c.push(`M${X(od)} ${l(y)}H${X(x - PRZERWA)}`)
        od = Math.max(od, x + PRZERWA)
    }
    if (koniec > od) c.push(`M${X(od)} ${l(y)}H${X(koniec)}`)
    return c.join('')
}
