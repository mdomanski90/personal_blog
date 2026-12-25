import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bledyPol, czytajPlikMaterialu, zlozPlikMaterialu } from './material-plik'
import { brakiPraw, calaStrona, CALA_STRONA, podpisZrodla, PUSTE_POLA, tekstStrony, wstawZnacznik, zmienTekstStrony, type ObjasnienieEdycji } from './material-model'

const PLIK = `---
title: 'Akt: próbny'
type: akt
temporal: '1868-03-10'
visibility: publiczne
file: /pliki/akt/skan.pdf
spatial:
  - testowo
subject: []
relation: []
collections: []
institutions: []
mapPoints:
  - name: Próbne
    type: wies
    coordinates: 51.5, 32.4
    approximate: false
rights: domena publiczna
sources:
  - Metryki, s. 4
dateSubmitted: 2026-11-01
onHomepage: true
focus: srodek
contributeHide: false
dopisane: ręcznie
---
Opis **aktu**.

{% material id="inny" /%}
`
test('odczyt i zapis bez zmian daje ten sam plik – w kolejności pól Keystatic, z plikiem, datą i polem dopisanym ręcznie', () => {
    const d = czytajPlikMaterialu(PLIK)
    assert.deepEqual([d.pola.title, d.pola.temporal, d.pola.dateSubmitted, d.pola.creator, d.plik], ['Akt: próbny', '1868-03-10', '2026-11-01', '', '/pliki/akt/skan.pdf'])
    assert.equal(zlozPlikMaterialu(PLIK, d.pola, d.tresc), PLIK)
})
test('zmiana jednego pola zmienia tylko to pole; puste pole znika z pliku', () => {
    const d = czytajPlikMaterialu(PLIK)
    const n = zlozPlikMaterialu(PLIK, { ...d.pola, creator: 'Parafia', rights: '' }, d.tresc)
    assert.deepEqual(n.split('\n').filter((x) => !PLIK.split('\n').includes(x)), ['creator: Parafia'])
    assert.ok(!n.includes('rights:'))
    assert.ok(n.endsWith('Opis **aktu**.\n\n{% material id="inny" /%}\n'))
})
test('nowy materiał: minimalny plik czyta się z powrotem', () => {
    const p = { ...PUSTE_POLA, title: 'Nowy', dateSubmitted: '2026-12-25' }
    const t = zlozPlikMaterialu(null, p, '')
    assert.deepEqual(czytajPlikMaterialu(t).pola, p)
})
test('błędy pól po polsku, z nazwą pola', () => {
    assert.deepEqual(bledyPol({ ...PUSTE_POLA, title: 'A' }), [])
    const b = bledyPol({ ...PUSTE_POLA, title: ' ', temporal: 'wczoraj', reportedBy: 'a@b.pl', type: 'zle', mapPoints: [{ name: 'X', description: '', type: 'wies', coordinates: 'gdzieś', approximate: false }] })
    assert.equal(b[0], 'Wpisz tytuł.')
    for (const w of [/rodzaj/, /data powstania.*Niepoprawny zapis daty/, /punkty na mapie.*współrzędne/, /zgłosił.*Bez adresu e-mail/]) assert.ok(b.some((x) => w.test(x)), `${w} w ${b.join(' | ')}`)
})
test('tekst strony = odczyt na całej stronie; zaznaczenie fragmentu nim nie jest', () => {
    const f: ObjasnienieEdycji = { id: 'o-frag1', strona: 's-1.jpg', x: 10, y: 10, w: 20, h: 5, rodzaj: 'odczyt', tekst: 'Jan', powiazania: [], opracowal: '', widocznosc: 'publiczne' }
    assert.ok(!calaStrona(f)); assert.ok(calaStrona({ ...f, ...CALA_STRONA })); assert.ok(!calaStrona({ ...f, ...CALA_STRONA, rodzaj: 'pieczec' }))
    const n = { id: 'o-nowy1', opracowal: 'Test' }
    let l = zmienTekstStrony([f], 's-1.jpg', 'odczyt', { tekst: 'Состоялось', jezyki: ['ru'] }, n)
    assert.deepEqual([l.length, tekstStrony(l, 's-1.jpg', 'odczyt')?.tekst, tekstStrony(l, 's-1.jpg', 'odczyt')?.jezyki], [2, 'Состоялось', ['ru']])
    assert.equal(tekstStrony(l, 's-2.jpg', 'odczyt'), undefined)
    l = zmienTekstStrony(l, 's-1.jpg', 'odczyt', { tekst: '' }, n)
    assert.deepEqual(l, [f])
    assert.equal(zmienTekstStrony(l, 's-1.jpg', 'tlumaczenie', { jezyki: ['pl'] }, n), l, 'sam język bez tekstu nic nie dodaje')
})
test('wstawki, podpis pod skanem, braki', () => {
    assert.deepEqual(wstawZnacznik('Jan syn', 3, 3, 'nieczytelne'), { tekst: 'Jan[…] syn', kursor: 6 })
    assert.deepEqual(wstawZnacznik('Jan syn', 0, 3, 'niepewne'), { tekst: 'Jan [?] syn', kursor: 7 })
    const p = { ...PUSTE_POLA, repository: 'AP Próbne', identifier: '62/1' }
    assert.equal(podpisZrodla(p), 'AP Próbne · 62/1')
    assert.deepEqual(brakiPraw(p), ['prawa']); assert.deepEqual(brakiPraw(PUSTE_POLA), ['pochodzenie', 'prawa'])
})
