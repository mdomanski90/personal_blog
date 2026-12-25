// Łatka spójności (25.12): polskie napisy Keystatic – słownik zgodny z zainstalowaną wersją, podmiana tylko całych napisów.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { NAPISY, POCZATEK_SZKICU, poPolsku } from './keystatic-pl'

test('Keystatic po polsku: cały napis, z odstępami na brzegach; fragmenty i zwykły tekst bez zmian', () => {
    assert.equal(poPolsku('Choose file'), 'Wybierz plik')
    assert.equal(poPolsku(' Unsaved '), ' niezapisane zmiany ')
    assert.equal(poPolsku('Table of contents'), null)
    assert.equal(poPolsku('Dodaj'), null)
    assert.equal(poPolsku('toString'), null)
    assert.equal(poPolsku('Tytuł is required'), '„Tytuł” – uzupełnij to pole')
    assert.equal(poPolsku('Imię i nazwisko must not be empty'), '„Imię i nazwisko” – uzupełnij to pole')
    assert.equal(poPolsku('Od roku must be a whole number'), '„Od roku” – liczba całkowita')
})

test('Keystatic po polsku: napisy ze słownika są w zainstalowanej wersji (po aktualizacji – sprawdzić, co się zmieniło)', () => {
    const pliki = (k: string): string[] => fs.readdirSync(k, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'declarations' ? [] : pliki(path.join(k, e.name))) : /\.m?js$/.test(e.name) && !/node|worker|react-server|\.cjs/.test(e.name) ? [path.join(k, e.name)] : []))
    const kod = ['@keystatic/core/dist', '@keystar/ui/dist'].flatMap((d) => (fs.existsSync(`node_modules/${d}`) ? pliki(`node_modules/${d}`) : [])).map((p) => fs.readFileSync(p, 'utf8')).join('\n')
    const jest = (t: string) => [t, t.replaceAll('…', '\\u2026'), t.replaceAll('"', '\\"'), t.replaceAll('"', '\\"').replaceAll('…', '\\u2026'), t.replace('…', '...').replaceAll('"', '\\"')].some((w) => kod.includes(w))
    assert.ok(jest(POCZATEK_SZKICU[0]), POCZATEK_SZKICU[0])
    const brak = Object.keys(NAPISY).filter((k) => !/^Heading \d$/.test(k) && !jest(k))
    assert.deepEqual(brak, [])
})
