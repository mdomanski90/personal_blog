// Łatka spójności (25.12): sekcje formularzy – żadne pole nie ginie, nagłówek nic nie zapisuje.
import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createReader } from '@keystatic/core/reader'
import konfiguracja from '../../keystatic.config'
import { PRZEDROSTEK_SEKCJI, sekcja, zSekcjami } from './sekcje'
import { etykietyPol } from './historia-adresy'

const kolekcje = konfiguracja.collections as unknown as Record<string, { schema: Record<string, { label?: string }>; path: string }>

test('sekcje: pole pominięte, powtórzone albo nieznane – błąd przy starcie', () => {
    const s = { a: 1, b: 2 }
    assert.deepEqual(Object.keys(zSekcjami({ x: ['b'], y: ['a'] }, s)), ['_sekcja1', 'b', '_sekcja2', 'a'])
    assert.throws(() => zSekcjami({ x: ['a'] }, s), /Pola bez sekcji: b/)
    assert.throws(() => zSekcjami({ x: ['a', 'b'], y: ['a'] }, s), /w dwóch sekcjach/)
    assert.throws(() => zSekcjami({ x: ['a', 'b', 'c' as 'a'] }, s), /nie ma pola c/)
})

test('sekcje: nagłówek nie zapisuje niczego do pliku i nie ma etykiety w historii zmian', () => {
    const s = sekcja('podstawowe')
    assert.deepEqual(s.serialize(null), { value: undefined })
    assert.equal(s.parse('cokolwiek'), null)
    assert.ok(!Object.keys(etykietyPol('miejsca/x.mdoc')).some((k) => k.startsWith(PRZEDROSTEK_SEKCJI)))
    assert.equal(etykietyPol('miejsca/x.mdoc').coordinates, 'współrzędne')
})

test('sekcje: długie formularze zaczynają się od „podstawowe” z tytułem i widocznością', () => {
    const dlugie = Object.entries(kolekcje).filter(([, k]) => Object.keys(k.schema).some((p) => p.startsWith(PRZEDROSTEK_SEKCJI)))
    assert.deepEqual(dlugie.map(([n]) => n).sort(), ['hasla', 'ksiegi', 'materialy', 'miejsca', 'obiekty', 'parafie', 'publikacje', 'tematy', 'zbiory'])
    for (const [n, k] of dlugie) {
        const pola = Object.keys(k.schema)
        assert.deepEqual(pola.slice(0, 2), ['_sekcja1', 'title'], n)
        const druga = pola.indexOf('_sekcja2')
        if ('visibility' in k.schema) assert.ok(pola.indexOf('visibility') < druga, `${n}: widoczność w pierwszej sekcji`)
    }
})

test('sekcje: plik zapisany przed łatką (dawna kolejność pól) czyta się bez zmian', async () => {
    const kat = await fs.mkdtemp(path.join(os.tmpdir(), 'sekcje-'))
    try {
        await fs.mkdir(path.join(kat, 'content/miejsca'), { recursive: true })
        await fs.writeFile(path.join(kat, 'content/miejsca/testowo.mdoc'), '---\ntitle: Testowo\nalternative:\n  - Testowa\ntype: wies\ncoordinates: 52.1, 22.5\nvisibility: ja\nnote: uwaga\n---\nHistoria.\n')
        const w = await createReader(kat, konfiguracja).collections.miejsca.read('testowo')
        assert.equal(w?.title, 'Testowo'); assert.deepEqual([...(w?.alternative ?? [])], ['Testowa']); assert.equal(w?.coordinates, '52.1, 22.5'); assert.equal(w?.visibility, 'ja'); assert.equal(w?.note, 'uwaga')
    } finally { await fs.rm(kat, { recursive: true, force: true }) }
})
