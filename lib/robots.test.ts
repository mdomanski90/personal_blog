// Łatka 05.12: roboty nie chodzą po wariantach drzewa (504 na VPS), karty osób zostają dostępne.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import robots, { ZAKAZANE_DLA_ROBOTOW } from '../app/robots'

// dopasowanie reguły robots.txt jak u Google: prefiks ścieżki z zapytaniem, „*” = dowolny ciąg
const pasuje = (regula: string, adres: string) => {
    const koniec = regula.endsWith('$')
    const wzor = (koniec ? regula.slice(0, -1) : regula).split('*').map((c) => c.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')
    return new RegExp('^' + wzor + (koniec ? '$' : '')).test(adres)
}
const zakazany = (adres: string) => ZAKAZANE_DLA_ROBOTOW.some((r) => pasuje(r, adres))

test('robots: całe drzewo i warianty drzewa na karcie zakazane', () => {
    for (const a of ['/osoby/drzewo', '/osoby/drzewo?od=jan-1831', '/osoby/jan-1831?wstecz=3', '/osoby/jan-1831?naprzod=2&wstecz=1', '/osoby/jan?rodzenstwo=1'])
        assert.ok(zakazany(a), a)
})
test('robots: karty osób, lista osób i strona główna dostępne', () => {
    for (const a of ['/', '/osoby', '/osoby/jan-1831', '/osoby/drzewiecki-1850', '/osoby/drzewowski-1850', '/biblioteka/ksiegi', '/miejsca/olszanka']) assert.ok(!zakazany(a), a)
})
test('robots: jedna reguła dla wszystkich robotów z listą zakazów', () => {
    const r = robots()
    assert.deepEqual(r.rules, [{ userAgent: '*', disallow: ZAKAZANE_DLA_ROBOTOW }])
})
