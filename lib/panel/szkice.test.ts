import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { dobrySzkic, mojeSzkice, usunSzkicPozycji, wczytajSzkicPozycji, zapiszSzkicPozycji } from './szkice'
import { uprawnieniaTrasy } from '../konta/model'

test('szkic pozycji: zapis, odczyt, lista, usunięcie; plik poza treścią strony', async () => {
    const k = await fs.mkdtemp(path.join(os.tmpdir(), 'szkice-'))
    try {
        assert.equal(await wczytajSzkicPozycji('osoba', 'jan-test', k), null)
        await zapiszSzkicPozycji('osoba', 'jan-test', { dane: { a: 1 }, baza: { a: 0 }, wersja: 3 }, k)
        const s = await wczytajSzkicPozycji('osoba', 'jan-test', k)
        assert.deepEqual([s?.dane, s?.baza, s?.wersja], [{ a: 1 }, { a: 0 }, 3])
        assert.deepEqual(await fs.readdir(path.join(k, 'content/_panel/szkice')), ['osoba.jan-test.wspolny.json'])
        assert.deepEqual((await mojeSzkice(k)).map((x) => `${x.rodzaj}/${x.id}`), ['osoba/jan-test'])
        await usunSzkicPozycji('osoba', 'jan-test', k)
        assert.deepEqual(await mojeSzkice(k), [])
    } finally { await fs.rm(k, { recursive: true, force: true }) }
})
test('szkic: tylko znane rodzaje i bezpieczne identyfikatory; trasa wymaga panelu', () => {
    assert.ok(dobrySzkic('material', 'akt-1868'))
    for (const [r, i] of [['material', '../x'], ['material', 'a/b'], ['wpis', 'a'], ['osoba', ''], ['osoba', 'a.b']]) assert.ok(!dobrySzkic(r, i), `${r} ${i}`)
    for (const m of ['GET', 'PUT', 'DELETE']) assert.deepEqual(uprawnieniaTrasy('/api/keystatic/panel/szkic', m), ['panel'])
    assert.deepEqual(uprawnieniaTrasy('/api/keystatic/osoby/zrodla', 'POST'), ['osoby'])
})
