import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { kontekstKeystatic } from '../../scripts/keystatic-kontekst.mjs'

test('edytor opisu materiału: zainstalowana wersja Keystatic ma kontekst konfiguracji w oczekiwanym miejscu', () => {
    const k = kontekstKeystatic()
    assert.ok(k, 'nie znaleziono ConfigContext w @keystatic/core – po aktualizacji paczki opis materiału pokazałby się jako zwykły tekst')
    assert.match(fs.readFileSync(path.join(process.cwd(), k!.plik), 'utf8'), /const ConfigContext = [^\n]*createContext\(/)
})
