import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adresZPola, bezpiecznyAdres, dodajCytat, materialCytatu, opisCytatu, zrodlaKarty } from './cytaty'
import { polaczZRecznymi } from './dane'
import type { Drzewo, Osoba } from './model'

test('materiał z archiwum rozpoznany po adresie, inne adresy – nie', () => {
    assert.equal(materialCytatu({ www: '/archiwum/akt-1868' }), 'akt-1868')
    for (const www of ['/archiwum/zbiory/x', 'https://x.pl/archiwum/a', '/archiwum/../a', undefined]) assert.equal(materialCytatu({ www }), null)
})
test('odnośnik tylko http/https; „www.” dostaje https', () => {
    assert.equal(bezpiecznyAdres('javascript:alert(1)'), null)
    assert.equal(bezpiecznyAdres('https://przyklad.pl/a'), 'https://przyklad.pl/a')
    assert.equal(adresZPola('www.przyklad.pl'), 'https://www.przyklad.pl/')
    assert.equal(adresZPola('javascript:alert(1)'), null)
})
test('tytuł materiału niedostępnego dla konta nie jest pokazywany', () => {
    assert.equal(opisCytatu({ www: '/archiwum/tajny' }, {}, {}).tytul, 'materiał z archiwum (niedostępny)')
    assert.equal(opisCytatu({ zrodlo: 'zr-1', strona: 's. 5' }, { 'zr-1': { id: 'zr-1', tytul: 'Metryki', autor: 'J. Testowy' } }, {}).tytul, 'J. Testowy, Metryki')
})
test('cytat nie powtarza się; źródła karty zebrane z miejscami użycia', () => {
    const c = { www: '/archiwum/a', strona: 'akt 1' }
    const l = dodajCytat(dodajCytat(undefined, c), { ...c })
    assert.equal(l.length, 1)
    const w = zrodlaKarty({ cytaty: [c], zdarzenia: [{ id: '1', rodzaj: 'urodzenie', cytaty: [c, { zrodlo: 's1' }] }] }, [{ id: '2', rodzaj: 'slub', cytaty: [{ zrodlo: 's1' }] }])
    assert.deepEqual(w.map((x) => x.uzyte), [['cała karta', 'urodzenie'], ['urodzenie', 'ślub']])
})
test('import drzewa: źródła dodane w panelu zostają, źródła z poprzedniego pliku są zastąpione', () => {
    const o = (id: string, x: Partial<Osoba> = {}) => ({ id, imiona: 'Test', nazwisko: id, plec: 'U', zdarzenia: [], zyje: 'auto', widocznosc: 'auto', wersja: 1, ...x }) as Osoba
    const d = (osoby: Osoba[], z: [string, string][]): Drzewo => ({ osoby: new Map(osoby.map((x) => [x.id, x])), rodziny: new Map(), zrodla: new Map(z.map(([id, tytul]) => [id, { id, tytul }])) })
    const w = polaczZRecznymi(d([o('a')], [['s1', 'stare'], ['zr-x', 'moje']]), d([o('b', { gedcomId: 'I1' })], [['s1', 'nowe']]))
    assert.deepEqual([...w.drzewo.zrodla.values()].map((x) => x.tytul), ['nowe', 'moje'])
})
