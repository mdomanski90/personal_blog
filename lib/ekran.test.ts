import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BEZCZYNNOSC_MS, ileWstecz, jestEkran, odczytajPoczatek, poczatekWizyty, WAZNOSC_POCZATKU_MS, zEkranem } from './ekran'

test('ekran: tylko dopisek ekran=1; adres z dopiskiem zachowuje inne parametry', () => {
    assert.deepEqual(['?ekran=1', '?a=2&ekran=1', '?ekran=0', '?ekran', ''].map(jestEkran), [true, true, false, false, false])
    assert.equal(zEkranem('/osoby/x'), '/osoby/x?ekran=1')
    assert.equal(zEkranem('/osoby/x?wstecz=2'), '/osoby/x?wstecz=2&ekran=1')
    assert.equal(BEZCZYNNOSC_MS, 120_000)
})
const h = (pozycja: number | null, dlugosc: number, naprzod = 0) => ({ pozycja, dlugosc, naprzod })
test('ekran: powrót przed wizytę jednym skokiem, także po przejściu przez inny adres (logowanie)', () => {
    const start = poczatekWizyty(null, h(0, 2), 1000)
    assert.equal(ileWstecz(start, h(0, 2)), 1)
    assert.equal(ileWstecz(start, h(3, 5)), 4)
    // po logowaniu na innym adresie navigation liczy od zera, licznik historii – nie
    assert.equal(ileWstecz(start, h(0, 5)), 4)
    // pełna historia (50): licznik stoi, pozycja nadal się zgadza
    assert.equal(ileWstecz(poczatekWizyty(null, h(0, 50), 0), h(3, 50)), 4)
    // po cofnięciu się w obrębie strony
    assert.equal(ileWstecz(start, h(1, 9, 3)), 5)
    assert.equal(ileWstecz(start, h(0, 1)), 0)
})
test('ekran: bez Navigation API jedno cofnięcie', () => {
    assert.equal(ileWstecz({ miejsce: 1, kiedy: 0 }, h(null, 6)), 1)
    assert.equal(ileWstecz({ miejsce: 0, kiedy: 0 }, h(null, 1)), 0)
})
test('ekran: powrót z logowania z dopiskiem nie zaczyna wizyty od nowa; stary zapis – tak', () => {
    const start = poczatekWizyty(null, h(0, 2), 0)
    assert.equal(poczatekWizyty(start, h(0, 5), 60_000).miejsce, 1)
    assert.equal(poczatekWizyty(start, h(0, 5), WAZNOSC_POCZATKU_MS + 1).miejsce, 4)
    assert.equal(poczatekWizyty(start, h(0, 2), 60_000).miejsce, 1)
})
test('ekran: uszkodzony zapis początku wizyty jest pomijany', () => {
    assert.deepEqual([null, '', '{', '{"miejsce":"1","kiedy":2}', '{"miejsce":1,"kiedy":2}'].map(odczytajPoczatek), [null, null, null, null, { miejsce: 1, kiedy: 2 }])
})
