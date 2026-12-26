// Linie drzewa mają być rozróżnialne (życzenie właściciela 25.12): osobne tory, przerwy na przecięciach, różne kolory.
import fs from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kolory, sciezka, ulozTory, type UlozoneZejscie, type Zejscie } from './drzewo-linie'

const z = (f: string, sx: number, dzieci: number[], pien = true): Zejscie => ({ f, r: 0, sx, pien, dzieci })
const O = (zej: UlozoneZejscie[], q: UlozoneZejscie) => sciezka(q, { x: (x) => x, gora: 0, tor: (t) => 50 + 8 * t, dol: 100, obce: zej.filter((w) => w !== q) })
const zachodza = (p: UlozoneZejscie, q: UlozoneZejscie) => !p.prosta && !q.prosta && p.a <= q.b && q.a <= p.b
/** pseudolosowe rodziny – powtarzalne; każde dziecko ma swoje miejsce */
function losowe(n: number, ziarno: number): Zejscie[] {
    let s = ziarno
    const r = (do_: number) => Math.floor(((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648) * do_)
    const miejsca = Array.from({ length: n * 4 }, (_, i) => i * 136).sort(() => r(3) - 1)
    return Array.from({ length: n }, (_, i) => z(`f${i}`, i * 300 + r(200) + 0.5, miejsca.slice(i * 4, i * 4 + 1 + r(4))))
}

test('szyny zachodzące na siebie w poziomie nigdy nie leżą na tym samym torze (także gdy jest ich dużo)', () => {
    for (let k = 1; k <= 40; k++) {
        const { zejscia } = ulozTory(losowe(3 + (k % 9), k))
        for (const p of zejscia) for (const q of zejscia) if (p !== q && zachodza(p, q)) assert.notEqual(p.tor, q.tor)
    }
    const { torow } = ulozTory(Array.from({ length: 9 }, (_, i) => z(`f${i}`, 500 + i * 20, [0, 1000 + i * 40])))
    assert.equal(torow, 9, 'wcześniej były tylko cztery tory, a piąta szyna kładła się na innej')
})
test('kolejność torów: ta, która daje mniej przecięć', () => {
    // A nad B: przecina ją tylko pion pary B (1); B nad A: przecinają ją oba piony do dzieci B (2)
    const { zejscia: [a, b] } = ulozTory([z('a', 100, [500]), z('b', 300, [280, 320])])
    assert.ok(a.tor < b.tor)
    assert.equal(O([a, b], a).split('M').length - 1, 4, 'szyna A w dwóch kawałkach (jedna przerwa)')
    assert.equal(O([a, b], b).match(/H/g)?.length, 1, 'szyna B bez przerw')
})
test('pion nie biegnie po pionie innej rodziny – wejście do karty przesuwa się w bok', () => {
    const { zejscia: [, b] } = ulozTory([z('a', 300, [100, 200]), z('b', 500, [300, 600])])
    assert.ok(Math.abs(b.wejscia[0] - 300) >= 9 && Math.abs(b.wejscia[0] - 300) <= 28)
})
test('przecięcie: szyna ma przerwę tam, gdzie przechodzi pion innej rodziny', () => {
    const { zejscia } = ulozTory([z('a', 100, [50, 400]), z('b', 250, [250])])
    const a = zejscia[0]
    assert.equal(zejscia[1].prosta, true)
    const d = O(zejscia, a)
    assert.match(d, /H245(M|$)/)
    assert.match(d, /M255 /)
})
test('jedno dziecko prawie pod parą – prosta kreska, bez toru', () => {
    const { zejscia: [a], torow } = ulozTory([z('a', 100, [106])])
    assert.deepEqual([a.prosta, torow, O([a], a)], [true, 0, 'M100 0V100'])
})
test('kolory: jedyna rodzina w odstępie szara, sąsiadki różne, także przez wspólną osobę', () => {
    const g1 = ulozTory([z('dziadkowie', 0, [0, 200])]).zejscia
    const g2 = ulozTory([z('a', 0, [0, 50]), z('b', 100, [90, 150]), z('c', 200, [190, 260])]).zejscia
    const g3 = ulozTory([z('d', 90, [80, 100]), z('e', 300, [290, 330])]).zejscia
    const k = kolory([g1, g2, g3], (f) => (f === 'd' ? ['b'] : []))
    assert.equal(k.get('dziadkowie'), 0)
    assert.equal(new Set([k.get('a'), k.get('b'), k.get('c')]).size, 3)
    assert.notEqual(k.get('d'), k.get('b'))
    assert.ok([...k.values()].every((x) => x >= 0 && x <= 7))
})

// zgłoszenie właściciela 25.12 (zrzut): dziura w narożniku klamry rodzeństwa – pozioma kreska nie dochodziła do pionu
/** ile osobnych kawałków ma linia; przerwa na przecięciu (10, przy dwóch pionach obok siebie do 22) nie dzieli jej na dwa */
function kawalki(d: string): number {
    const czesci = [...d.matchAll(/M([^M]*)/g)].map((m) => {
        const odc: [number, number, number, number][] = []
        const [p, ...reszta] = [...`M${m[1]}`.matchAll(/([MHVQ])([^MHVQ]*)/g)].map((q) => [q[1], q[2].trim().split(/[ ,]+/).map(Number)] as const)
        let [x, y] = p[1]
        const konce = [[x, y]]
        for (const [k, n] of reszta) { const [x2, y2] = k === 'H' ? [n[0], y] : k === 'V' ? [x, n[0]] : [n[2], n[3]]; odc.push([x, y, x2, y2]); x = x2; y = y2 }
        konce.push([x, y])
        return { odc, konce }
    })
    const na = ([x, y]: number[], [a, b, c, e]: number[]) => (b === e ? Math.abs(y - b) < 0.2 && x >= Math.min(a, c) - 0.2 && x <= Math.max(a, c) + 0.2 : a === c && Math.abs(x - a) < 0.2 && y >= Math.min(b, e) - 0.2 && y <= Math.max(b, e) + 0.2)
        || Math.hypot(x - a, y - b) < 0.2 || Math.hypot(x - c, y - e) < 0.2
    const grupa = czesci.map((_, i) => i)
    const lacz = (i: number, j: number) => { const z1 = grupa[i], z2 = grupa[j]; grupa.forEach((g, k) => { if (g === z1) grupa[k] = z2 }) }
    for (let i = 0; i < czesci.length; i++) for (let j = 0; j < czesci.length; j++) if (i !== j) {
        const styka = czesci[i].konce.some((k) => czesci[j].odc.some((o) => na(k, o)))
        const mostek = czesci[i].konce.some((k) => czesci[j].konce.some((q) => k[1] === q[1] && Math.abs(k[0] - q[0]) <= 22))
        if (styka || mostek) lacz(i, j)
    }
    return new Set(grupa).size
}
test('linia rodziny jest w jednym kawałku: klamra rodzeństwa, dziecko pod samą parą, każdy układ losowy', () => {
    for (const q of [z('klamra', 100, [100, 300, 500], false), z('klamra', 500, [100, 500], false), z('skraj', 100, [100, 300]), z('skraj', 300, [100, 300]), z('środek', 200, [100, 200, 300]), z('sam', 100, [300])]) {
        const { zejscia: [u] } = ulozTory([q])
        assert.equal(kawalki(O([u], u)), 1, `${q.f} ${q.sx} ${q.dzieci}: ${O([u], u)}`)
    }
    for (let k = 1; k <= 40; k++) {
        const { zejscia } = ulozTory(losowe(3 + (k % 9), k).map((q, i) => ({ ...q, pien: i % 4 !== 0 || q.dzieci.length < 2 })))
        for (const u of zejscia) assert.equal(kawalki(O(zejscia, u)), 1, `ziarno ${k}, ${u.f}: ${O(zejscia, u)}`)
    }
})

test('plakietki „↑ 3 pok.” i „↓ 5 pok.” nie zasłaniają trzywierszowego nazwiska ani lat (26.12)', () => {
    const css = fs.readFileSync('app/globals.css', 'utf8'), kod = fs.readFileSync('lib/osoby/drzewo.ts', 'utf8')
    const regula = (s: string) => css.split('\n').find((w) => w.startsWith(s))!
    const px = (s: string, w: string) => Number(new RegExp(`[ ;{]${w}: ?([0-9.]+)px`).exec(regula(s))![1])
    const KH = Number(/\bKH = (\d+)/.exec(kod)![1]), karta = '.drzewo .dr-karta { position'
    assert.equal(px(karta, 'height'), KH)
    // 3 wiersze po 12 px i lata 11 px, interlinia 1.2, odstęp 2 px
    const tekst = 1.2 * (3 * 12 + 11) + 2, wolne = (KH - tekst) / 2, plakietka = px('.drzewo .dr-pl { position', 'height')
    for (const [r, poza] of [['.drzewo .dr-pl:is(.dr-pl-g', 0.8], ['.drzewo .dr-pl-d {', 0.8]] as const) {
        const p = Math.abs(Number(/translate\(-50%, -(\d+)%\)/.exec(regula(r))![1])) / 100
        assert.equal(r.includes('pl-d') ? 1 - p : p, poza)
        assert.ok(plakietka * (1 - poza) < wolne, `${r}: na karcie ${plakietka * (1 - poza)} px, wolne ${wolne} px`)
    }
})
