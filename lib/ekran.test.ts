import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BEZCZYNNOSC_MS, ileWstecz, jestEkran, odczytajPoczatek, zEkranem } from './ekran'

test('ekran: tylko dopisek ekran=1; adres z dopiskiem zachowuje inne parametry', () => {
    assert.deepEqual(['?ekran=1', '?a=2&ekran=1', '?ekran=0', '?ekran', ''].map(jestEkran), [true, true, false, false, false])
    assert.equal(zEkranem('/osoby/x'), '/osoby/x?ekran=1')
    assert.equal(zEkranem('/osoby/x?wstecz=2'), '/osoby/x?wstecz=2&ekran=1')
    assert.equal(BEZCZYNNOSC_MS, 120_000)
})
test('ekran: powrót przed pierwszą stronę wizyty, niezależnie od liczby otwartych kart; bez historii – bez przycisku', () => {
    assert.equal(ileWstecz({ pozycja: 0, dlugosc: 2 }, { pozycja: 0, dlugosc: 2 }), 1)
    assert.equal(ileWstecz({ pozycja: 0, dlugosc: 2 }, { pozycja: 3, dlugosc: 5 }), 4)
    // po cofnięciu się w obrębie strony liczy się pozycja, nie długość historii
    assert.equal(ileWstecz({ pozycja: 4, dlugosc: 6 }, { pozycja: 5, dlugosc: 9 }), 2)
    assert.equal(ileWstecz({ pozycja: null, dlugosc: 3 }, { pozycja: null, dlugosc: 5 }), 3)
    assert.equal(ileWstecz({ pozycja: 0, dlugosc: 1 }, { pozycja: 0, dlugosc: 1 }), 0)
    assert.equal(ileWstecz({ pozycja: 0, dlugosc: 1 }, { pozycja: 2, dlugosc: 3 }), 0)
})
test('ekran: uszkodzony zapis początku wizyty jest pomijany', () => {
    assert.deepEqual([null, '', '{', '{"pozycja":"1","dlugosc":2}', '{"pozycja":null,"dlugosc":2}'].map(odczytajPoczatek), [null, null, null, null, { pozycja: null, dlugosc: 2 }])
})
