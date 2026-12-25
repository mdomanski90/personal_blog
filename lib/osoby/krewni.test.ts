import { test } from 'node:test'
import assert from 'node:assert/strict'
import { indeksRelacji, type Drzewo, type Osoba, type Rodzina } from './model'
import { licznikPokolen, opisKrewnych } from './krewni'

const os = (id: string, plec: 'M' | 'K' | 'U' = 'M'): Osoba => ({ id, imiona: id, nazwisko: 'X', plec, zyje: 'nie', widocznosc: 'auto', wersja: 1, zdarzenia: [] } as Osoba)
const rodz = (id: string, maz: string | undefined, zona: string | undefined, dzieci: string[]): Rodzina => ({ id, maz, zona, dzieci, zdarzenia: [], wersja: 1 })
function stan(o: Osoba[], f: Rodzina[]) {
    const drzewo: Drzewo = { osoby: new Map(o.map((x) => [x.id, x])), rodziny: new Map(f.map((x) => [x.id, x])), zrodla: new Map() }
    return { drzewo, relacje: indeksRelacji(drzewo) }
}
const S = stan([os('Jan'), os('Anna', 'K'), os('Ewa', 'K'), os('Piotr'), os('Maria', 'K'), os('Wnuk'), os('Prawnuk'), os('Sam')], [
    rodz('a', 'Jan', 'Anna', ['Ewa']), rodz('b', 'Piotr', 'Ewa', ['Wnuk', 'Maria']), rodz('c', 'Wnuk', undefined, ['Prawnuk']),
])
const tak = () => true

test('opis krewnych: rodzice, małżonek według płci, liczba dzieci', () => {
    assert.equal(opisKrewnych(S, 'Ewa', tak), 'rodzice: Jan X, Anna X · mąż: Piotr X · dzieci: 2')
    assert.equal(opisKrewnych(S, 'Prawnuk', tak), 'ojciec: Wnuk X')
    assert.equal(opisKrewnych(S, 'Sam', tak), '')
})
test('opis krewnych: osoba ukryta nie zostawia śladu, także w liczbie dzieci', () => {
    assert.equal(opisKrewnych(S, 'Ewa', (x) => !['Anna', 'Piotr', 'Maria'].includes(x)), 'ojciec: Jan X · dzieci: 1')
})
test('pokolenia do rozwinięcia: najdłuższa gałąź; za osobą ukrytą już nie liczymy', () => {
    const l = licznikPokolen(S, tak)
    assert.deepEqual([l('Jan', 'naprzod'), l('Ewa', 'naprzod'), l('Maria', 'naprzod'), l('Prawnuk', 'wstecz'), l('Jan', 'wstecz')], [3, 2, 0, 3, 0])
    assert.equal(licznikPokolen(S, (x) => x !== 'Wnuk')('Jan', 'naprzod'), 2)
})
test('błędne kółko w danych nie zapętla liczenia', () => {
    const K = stan([os('a'), os('b')], [rodz('r1', 'a', undefined, ['b']), rodz('r2', 'b', undefined, ['a'])])
    assert.ok(licznikPokolen(K, tak)('a', 'naprzod') <= 2)
})
