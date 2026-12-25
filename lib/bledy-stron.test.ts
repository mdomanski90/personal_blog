// Łatka 25.12 (audyt nr 3, A3-02 i A3-12 / ERR-04): błąd mapy nie zabiera strony, a ekrany błędów są nasze i po polsku.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const czytaj = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const tsx = (dir: string): string[] => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((w) => (w.isDirectory() ? tsx(`${dir}/${w.name}`) : w.name.endsWith('.tsx') ? [`${dir}/${w.name}`] : []))

test('mapa jest zawsze w granicy błędu: MapaMiejsc używa tylko MapaMiejscLeniwa, a ta – BezMapy', () => {
    assert.match(czytaj('app/components/MapaMiejscLeniwa.tsx'), /<BezMapy><MapaMiejsc \{\.\.\.props\} \/><\/BezMapy>/)
    const inne = tsx('app').filter((p) => !/components\/MapaMiejsc(Leniwa)?\.tsx$/.test(p) && /import (?!type)[^\n]*from '[^']*\/MapaMiejsc'|import\('[^']*\/MapaMiejsc'\)|new MapaGL|from 'maplibre-gl'/.test(czytaj(p)))
    assert.deepEqual(inne, [], 'mapa poza MapaMiejscLeniwa – bez granicy błędu znika cała strona')
})

test('granica błędu rozpoznaje brak WebGL po treści komunikatu MapLibre', async () => {
    const { brakWebgl } = await import('../app/components/BezMapy')
    assert.equal(brakWebgl(new Error('WebGL2 is required to display this map.')), true)
    assert.equal(brakWebgl(new Error('Loading chunk 123 failed')), false)
    assert.equal(brakWebgl(undefined), false)
})

test('ekrany błędów istnieją i mówią po polsku', () => {
    for (const [p, tekst] of [['app/not-found.tsx', 'nie ma takiej strony'], ['app/error.tsx', 'coś poszło nie tak'], ['app/global-error.tsx', 'coś poszło nie tak'], ['app/keystatic/error.tsx', 'nie udało się pokazać tego ekranu']]) assert.ok(czytaj(p).includes(tekst), p)
})

test('404 nie zależy od adresu ani od czytelnika – nie zdradza, że pozycja istnieje', () => {
    assert.doesNotMatch(czytaj('app/not-found.tsx'), /headers\(|cookies\(|poziomCzytelnika|zalogowany|usePathname/)
})
