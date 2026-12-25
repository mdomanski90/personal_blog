import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rowne, scal3, wstaw } from './scal'

test('równość: kolejność kluczy i klucz z undefined bez znaczenia, kolejność listy ma znaczenie', () => {
    assert.ok(rowne({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1, d: undefined }))
    assert.ok(!rowne([1, 2], [2, 1]))
    assert.ok(!rowne({ a: '' }, {}))
})
test('zmiany w różnych polach łączą się same', () => {
    const b = { tytul: 'A', opis: 'x', pola: { a: 1, b: 1 } }
    const w = scal3(b, { ...b, tytul: 'Mój', pola: { a: 2, b: 1 } }, { ...b, opis: 'ich', pola: { a: 1, b: 3 } })
    assert.deepEqual(w, { wynik: { tytul: 'Mój', opis: 'ich', pola: { a: 2, b: 3 } }, roznice: [] })
})
test('to samo pole zmienione po obu stronach – konflikt, zostaje moja wersja', () => {
    const w = scal3({ t: 'A' }, { t: 'B' }, { t: 'C' })
    assert.deepEqual(w, { wynik: { t: 'B' }, roznice: [{ sciezka: ['t'], moje: 'B', ich: 'C' }] })
    assert.deepEqual(scal3({ t: 'A' }, { t: 'B' }, { t: 'B' }).roznice, [])
})
test('listy z identyfikatorem: dodane po obu stronach zostają, usunięte bez zmian znika, usunięte a zmienione – konflikt', () => {
    const b = { l: [{ id: 'a', t: 1 }, { id: 'b', t: 1 }, { id: 'c', t: 1 }] }
    const moje = { l: [{ id: 'a', t: 2 }, { id: 'c', t: 1 }, { id: 'm', t: 0 }] } // zmienione a, usunięte b, dodane m
    const ich = { l: [{ id: 'a', t: 1 }, { id: 'b', t: 9 }, { id: 'i', t: 0 }] } // zmienione b, usunięte c, dodane i
    const w = scal3(b, moje, ich)
    assert.deepEqual(w.wynik.l.map((x) => x.id), ['a', 'm', 'i'])
    assert.equal(w.wynik.l[0].t, 2)
    assert.deepEqual(w.roznice, [{ sciezka: ['l', '#b'], moje: undefined, ich: { id: 'b', t: 9 } }])
})
test('kolejność zmieniona tylko po drugiej stronie jest brana stamtąd', () => {
    const l = (s: string, t = 1) => ({ l: [...s].map((id) => ({ id, t: id === 'a' ? t : 1 })) })
    assert.deepEqual(scal3(l('abc'), l('abc', 5), l('cab')).wynik.l.map((x) => `${x.id}${x.t}`), ['c1', 'a5', 'b1'])
})
test('listy tekstów (powiązania): suma zmian z obu stron', () => {
    assert.deepEqual(scal3({ o: ['a', 'b'] }, { o: ['a', 'b', 'm'] }, { o: ['b', 'i'] }), { wynik: { o: ['b', 'm', 'i'] }, roznice: [] })
})
test('wstaw: pole, pozycja listy, usunięcie i przywrócenie pozycji', () => {
    const d = { p: { a: 1 }, l: [{ id: 'x', t: 1 }] }
    assert.deepEqual(wstaw(d, ['p', 'a'], 2).p, { a: 2 })
    assert.deepEqual(wstaw(d, ['l', '#x', 't'], 3).l, [{ id: 'x', t: 3 }])
    assert.deepEqual(wstaw(d, ['l', '#x'], undefined).l, [])
    assert.deepEqual(wstaw(d, ['l', '#y'], { id: 'y', t: 0 }).l.map((x) => x.id), ['x', 'y'])
    assert.deepEqual(wstaw(d, ['p', 'a'], undefined).p, {})
    assert.deepEqual(d, { p: { a: 1 }, l: [{ id: 'x', t: 1 }] })
})

test('całości: położenie zmienione w dwóch miejscach to konflikt, a nie mieszanka x i y', () => {
    const p = (x: number, y: number) => ({ elementy: [{ id: 'a', g: { k: 'r', x, y } }] })
    assert.deepEqual(scal3(p(0, 0), p(0, 5), p(7, 0)).wynik, p(7, 5)) // bez wskazania – zwykłe pola
    const w = scal3(p(0, 0), p(0, 5), p(7, 0), ['g'])
    assert.deepEqual(w, { wynik: p(0, 5), roznice: [{ sciezka: ['elementy', '#a', 'g'], moje: p(0, 5).elementy[0].g, ich: p(7, 0).elementy[0].g }] })
    assert.deepEqual(scal3(p(0, 0), p(0, 0), p(7, 0), ['g']).wynik, p(7, 0))
})
