// Łatka 25.12 (audyt nr 3, A3-04 / PNL-16): starsza otwarta karta nie wyrzuca nowych skanów do kosza (zasada 2.3).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { dopiszStrone, katalogStron, stronyMaterialu, wersjaStron, zmienStrony } from './strony-materialow'

const kat = fs.mkdtempSync(path.join(os.tmpdir(), 'strony-'))
process.chdir(kat)
test.after(() => { process.chdir(os.tmpdir()); fs.rmSync(kat, { recursive: true, force: true }) })

const M = 'mat-syntetyczny'
const pliki = () => stronyMaterialu(M).map((s) => s.plik)
const wKoszu = () => { try { return fs.readdirSync(path.join(katalogStron(M), '_kosz')) } catch { return [] } }
const dodaj = async (plik: string) => { fs.mkdirSync(katalogStron(M), { recursive: true }); fs.writeFileSync(path.join(katalogStron(M), plik), plik); await dopiszStrone(M, { plik }) }

test('zapis ze starszej listy: odmowa, nowy skan zostaje na liście i na dysku', async () => {
    await dodaj('s-1.jpg'); await dodaj('s-2.jpg')
    const stara = { lista: stronyMaterialu(M), wersja: wersjaStron(M) }
    await dodaj('s-3.jpg')
    assert.deepEqual(await zmienStrony(M, stara.lista.map((s) => ({ ...s, podpis: 'x' })), stara.wersja), { ok: false })
    assert.deepEqual(pliki(), ['s-1.jpg', 's-2.jpg', 's-3.jpg'])
    assert.deepEqual(wKoszu(), [])
    assert.ok(fs.existsSync(path.join(katalogStron(M), 's-3.jpg')))
})

test('zapis z bieżącej listy: podpis, kolejność i usunięcie; usunięty plik w koszu', async () => {
    assert.deepEqual(await zmienStrony(M, [{ plik: 's-3.jpg', podpis: ' verso ' }, { plik: 's-1.jpg' }], wersjaStron(M)), { ok: true })
    assert.deepEqual(stronyMaterialu(M), [{ plik: 's-3.jpg', podpis: 'verso' }, { plik: 's-1.jpg' }])
    assert.deepEqual(wKoszu(), ['s-2.jpg'])
})

test('strona spoza listy i powtórzona strona są pomijane', async () => {
    await zmienStrony(M, [{ plik: 's-1.jpg' }, { plik: 's-1.jpg' }, { plik: 's-obca.jpg' }, { plik: 's-3.jpg' }], wersjaStron(M))
    assert.deepEqual(pliki(), ['s-1.jpg', 's-3.jpg'])
})

test('kilka skanów dodanych naraz – żaden nie ginie', async () => {
    await Promise.all(['s-a.jpg', 's-b.jpg', 's-c.jpg'].map(dodaj))
    assert.deepEqual(pliki(), ['s-1.jpg', 's-3.jpg', 's-a.jpg', 's-b.jpg', 's-c.jpg'])
})
