// Łatka 25.12 (audyt nr 3, A3-03): osoba i jej śluby zapisywane razem – wszystko albo nic, z kontrolą wersji (zasada 2.3).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Konflikt, wczytajDrzewo, zapiszOsobe, zapiszOsobeZRodzinami, zapiszRodzine } from './dane'
import { poprawOsobe, poprawRodzine } from './model'

// osoby zmyślone; cały test w katalogu tymczasowym (dane.ts liczy ścieżki od process.cwd())
const kat = fs.mkdtempSync(path.join(os.tmpdir(), 'osoby-razem-'))
process.chdir(kat)
test.after(() => { process.chdir(os.tmpdir()); fs.rmSync(kat, { recursive: true, force: true }) })

const osoba = (id: string, plec: string) => poprawOsobe({ id, imiona: id, nazwisko: 'Testowy', plec, zdarzenia: [], zyje: 'nie', widocznosc: 'auto', wersja: 0 } as never)
const slub = (data: string) => [{ id: 'z1', rodzaj: 'slub' as const, data }]
test.before(async () => {
    for (const [id, p] of [['jan-test', 'M'], ['anna-test', 'K'], ['dziecko-test', 'U'], ['obcy-test', 'M']]) await zapiszOsobe(osoba(id, p))
    await zapiszRodzine(poprawRodzine({ id: 'r1', maz: 'jan-test', zona: 'anna-test', dzieci: ['dziecko-test'], zdarzenia: [], wersja: 0 }))
})
const stan = async () => { const d = await wczytajDrzewo(); return { jan: d.osoby.get('jan-test')!, r1: d.rodziny.get('r1')! } }

test('osoba i ślub w jednym zapisie; małżonkowie i dzieci bez zmian', async () => {
    const { jan, r1 } = await stan()
    const w = await zapiszOsobeZRodzinami('jan-test', { osoba: { ...jan, przydomek: 'Sowa' }, rodziny: [{ id: 'r1', zdarzenia: slub('1870-02-03'), wersja: r1.wersja }] })
    const po = await stan()
    assert.equal(po.jan.przydomek, 'Sowa')
    assert.equal(po.r1.zdarzenia[0].data, '1870-02-03')
    assert.deepEqual([po.r1.maz, po.r1.zona, po.r1.dzieci], ['jan-test', 'anna-test', ['dziecko-test']])
    assert.equal(w.osoba?.wersja, jan.wersja + 1)
    assert.equal(w.rodziny[0].wersja, r1.wersja + 1)
})

test('sam ślub – osoba nie dostaje nowej wersji', async () => {
    const { jan, r1 } = await stan()
    await zapiszOsobeZRodzinami('jan-test', { rodziny: [{ id: 'r1', zdarzenia: slub('1871'), wersja: r1.wersja }] })
    const po = await stan()
    assert.equal(po.jan.wersja, jan.wersja)
    assert.equal(po.r1.zdarzenia[0].data, '1871')
})

test('nieaktualna wersja małżeństwa – konflikt i nie zapisuje się także osoba', async () => {
    const { jan, r1 } = await stan()
    await assert.rejects(zapiszOsobeZRodzinami('jan-test', { osoba: { ...jan, przydomek: 'NIE' }, rodziny: [{ id: 'r1', zdarzenia: slub('1999'), wersja: r1.wersja - 1 }] }), Konflikt)
    assert.deepEqual(await stan(), { jan, r1 })
})

test('nieaktualna wersja osoby – konflikt i nie zapisuje się także ślub', async () => {
    const { jan, r1 } = await stan()
    await assert.rejects(zapiszOsobeZRodzinami('jan-test', { osoba: { ...jan, wersja: jan.wersja - 1 }, rodziny: [{ id: 'r1', zdarzenia: slub('1999'), wersja: r1.wersja }] }), Konflikt)
    assert.deepEqual(await stan(), { jan, r1 })
})

test('dwa równoczesne zapisy z tą samą wersją – przechodzi tylko pierwszy', async () => {
    const { jan } = await stan()
    const w = await Promise.allSettled([1, 2].map((n) => zapiszOsobeZRodzinami('jan-test', { osoba: { ...jan, przydomek: `P${n}` } })))
    assert.deepEqual(w.map((x) => x.status), ['fulfilled', 'rejected'])
    assert.equal((await stan()).jan.przydomek, 'P1')
})

test('rodziny, w której osoba nie jest małżonkiem, nie da się zmienić z jej karty', async () => {
    const { r1 } = await stan()
    for (const id of ['obcy-test', 'dziecko-test']) await assert.rejects(zapiszOsobeZRodzinami(id, { rodziny: [{ id: 'r1', zdarzenia: [], wersja: r1.wersja }] }), Konflikt)
    assert.deepEqual((await stan()).r1, r1)
})
