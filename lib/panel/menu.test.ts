// PK: menu panelu w danych – ustawienia (ukrywanie, kolejność), kompletność względem Keystatic, adresy publiczne, rodzaj widoku ramy.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { MENU, NIEUKRYWALNE, adresEdycji, aktywna, listaZAdresuKeystatic, menuWgUstawien, migrujUstawieniaMenu, pozycjeDoUstawien, rodzajWidoku, stronaZAdresuKeystatic, materialZAdresu } from './menu'

const hrefy = () => MENU.flatMap((g) => [g.href, ...g.pozycje.map((p) => p.href)]).filter(Boolean) as string[]

test('każda kolekcja i singleton Keystatic ma pozycję w menu panelu (także zespoły, przekierowania, kręgi)', () => {
    const cfg = fs.readFileSync(path.join(process.cwd(), 'keystatic.config.ts'), 'utf8')
    const klucze = [...cfg.matchAll(/^ {4}(\w+): (collection|singleton)\(/gm)].map((m) => [m[1], m[2]] as const)
    assert.ok(klucze.length >= 18, `za mało kluczy w konfiguracji: ${klucze.length}`)
    const h = hrefy()
    // P5: kolekcje przez listę panelu (/keystatic/panel/lista/<klucz>), singletony – wprost w Keystatic
    for (const [k, r] of klucze) assert.ok(h.includes(`/keystatic/${r}/${k}`) || (r === 'collection' && h.includes(`/keystatic/panel/lista/${k}`)), `brak w menu: ${r} ${k}`)
})

test('klucze pozycji menu są niepowtarzalne', () => {
    const k = MENU.flatMap((g) => [g.klucz, ...g.pozycje.map((p) => p.klucz)])
    const pow = k.filter((x, i) => k.indexOf(x) !== i && !MENU.some((g) => g.klucz === x && g.pozycje.some((p) => p.klucz === x)))
    assert.deepEqual(pow, [])
})

test('brak ustawienia = menu domyślne, nic ukrytego', () => {
    const m = menuWgUstawien(null)
    assert.deepEqual(m.map((g) => g.klucz), MENU.map((g) => g.klucz))
    assert.ok(m.every((g) => !g.ukryta && g.pozycje.every((p) => !p.ukryta)))
})

test('kolejność grup z ustawienia; nieznane i powtórzone klucze pomijane, brakujące grupy na końcu', () => {
    const m = menuWgUstawien({ kolejnosc: ['plany', 'nie-ma-takiej', 'plany', 'osoby-nie-grupa', 'tresci'] })
    assert.deepEqual(m.slice(0, 2).map((g) => g.klucz), ['plany', 'tresci'])
    assert.equal(m.length, MENU.length)
})

test('ukrycie wszystkich pozycji grupy ukrywa grupę; pulpitu i „menu panelu” nie da się ukryć', () => {
    const m = menuWgUstawien({ ukryte: ['publikacje', 'pulpit', 'menuPanelu', 'zespoly'] })
    assert.equal(m.find((g) => g.klucz === 'biblioteka')!.ukryta, true)
    assert.equal(m.find((g) => g.klucz === 'pulpit')!.ukryta, false)
    assert.equal(m.find((g) => g.klucz === 'administracja')!.pozycje.find((p) => p.klucz === 'menuPanelu')!.ukryta, false)
    const ks = m.find((g) => g.klucz === 'ksiegi')!
    assert.equal(ks.ukryta, false)
    assert.equal(ks.pozycje.find((p) => p.klucz === 'zespoly')!.ukryta, true)
    assert.ok(pozycjeDoUstawien().every((x) => !NIEUKRYWALNE.has(x.value)))
})

test('P7a: menu wg plansz – „osoby i drzewo” w głównej części, „administracja” zamiast „narzędzi”, „połącz wzmianki” w treściach', () => {
    assert.equal(MENU.find((g) => g.klucz === 'narzedzia'), undefined)
    assert.deepEqual(MENU.find((g) => g.klucz === 'osoby'), { klucz: 'osoby', nazwa: 'osoby i drzewo', ikona: 'osoby', href: '/keystatic/osoby', pozycje: [] })
    assert.deepEqual(MENU.find((g) => g.klucz === 'administracja')!.pozycje.map((p) => p.klucz), ['dostep', 'wyglad', 'kalendarz', 'menuPanelu', 'kregiStopka', 'przekierowania', 'system', 'operacje', 'szablony', 'wzorce'])
    assert.ok(MENU.find((g) => g.klucz === 'tresci')!.pozycje.some((p) => p.klucz === 'polacz'))
})

test('P7a: migracja zapisanego ustawienia menu – „narzedzia” → „administracja”, bez powtórzeń, drugi raz nic nie zmienia', () => {
    const stare = { ukryte: ['osoby', 'wzorce'], kolejnosc: ['plany', 'narzedzia', 'tresci'] }
    const nowe = migrujUstawieniaMenu(stare)
    assert.deepEqual(nowe, { ukryte: ['osoby', 'wzorce'], kolejnosc: ['plany', 'administracja', 'tresci'] })
    assert.equal(migrujUstawieniaMenu(nowe), nowe)
    assert.deepEqual(migrujUstawieniaMenu({ kolejnosc: ['administracja', 'narzedzia'] }).kolejnosc, ['administracja'])
    // kolejność po migracji działa w menu; dawna pozycja „osoby” ukryta = ukryta grupa „osoby i drzewo”
    const m = menuWgUstawien(nowe)
    assert.deepEqual(m.slice(0, 3).map((g) => g.klucz), ['plany', 'administracja', 'tresci'])
    assert.equal(m.find((g) => g.klucz === 'osoby')!.ukryta, true)
    const bez = {}
    assert.equal(migrujUstawieniaMenu(bez), bez)
})

test('„na stronie ↗”: pozycja Keystatic → strona publiczna; kolekcja bez strony – brak', () => {
    assert.equal(stronaZAdresuKeystatic('/keystatic/collection/miejsca/item/testowo'), '/miejsca/testowo')
    assert.equal(stronaZAdresuKeystatic('/keystatic/collection/materialy/item/mat-00'), '/archiwum/mat-00')
    assert.equal(stronaZAdresuKeystatic('/keystatic/collection/biogramy/item/os-jan'), '/osoby/os-jan')
    assert.equal(stronaZAdresuKeystatic('/keystatic/collection/ksiegi/item/x'), null)
    assert.equal(stronaZAdresuKeystatic('/keystatic/singleton/oProjekcie'), '/o-projekcie')
    assert.equal(stronaZAdresuKeystatic('/keystatic/collection/miejsca'), null)
})

test('P7a (D-PA-08): „edytuj tę stronę” – strona publiczna → edycja w panelu; listy i działy bez przycisku', () => {
    assert.equal(adresEdycji('/miejsca/testowo'), '/keystatic/collection/miejsca/item/testowo')
    assert.equal(adresEdycji('/wpisy/wpis-testowy/'), '/keystatic/collection/posts/item/wpis-testowy')
    assert.equal(adresEdycji('/archiwum/mat-00?strona=2'), '/keystatic/panel/materialy/mat-00') // warsztat 25.12: jeden ekran materiału
    assert.equal(stronaZAdresuKeystatic('/keystatic/panel/materialy/mat-00'), '/archiwum/mat-00')
    assert.deepEqual(['/keystatic/panel/materialy/mat-00/objasnienia', '/keystatic/panel/materialy/nowy', '/keystatic/panel/materialy'].map(materialZAdresu), ['mat-00', null, null])
    assert.ok(aktywna('/keystatic/panel/lista/materialy', '/keystatic/panel/materialy/mat-00', '') && !aktywna('/keystatic/panel/materialy', '/keystatic/panel/materialy/mat-00', ''))
    assert.equal(adresEdycji('/archiwum/zbiory/zb-1'), '/keystatic/collection/zbiory/item/zb-1')
    assert.equal(adresEdycji('/biblioteka/slownik/arenda'), '/keystatic/collection/hasla/item/arenda')
    assert.equal(adresEdycji('/osoby/os-jan'), '/keystatic/osoby/os-jan')
    assert.equal(adresEdycji('/plany/cmentarz-testowo'), '/keystatic/plany/cmentarz-testowo')
    assert.equal(adresEdycji('/'), '/keystatic/singleton/stronaGlowna')
    assert.equal(adresEdycji('/o-projekcie'), '/keystatic/singleton/oProjekcie')
    for (const p of ['/miejsca', '/archiwum', '/archiwum/zbiory', '/osoby', '/osoby/drzewo', '/biblioteka/slownik', '/szukaj', '/zaloguj', '/moje-konto', '/plany'])
        assert.equal(adresEdycji(p), null, p)
})

test('rodzaj widoku ramy: strony panelu, edytor planu (kolumna ikon), Keystatic', () => {
    assert.equal(rodzajWidoku('/keystatic/panel'), 'panel')
    assert.equal(rodzajWidoku('/keystatic/osoby/os-jan'), 'panel')
    assert.equal(rodzajWidoku('/keystatic/plany'), 'panel')
    assert.equal(rodzajWidoku('/keystatic/plany/typy'), 'panel')
    assert.equal(rodzajWidoku('/keystatic/plany/cmentarz-testowo'), 'edytor-planu')
    assert.equal(rodzajWidoku('/keystatic/plany/typowo'), 'edytor-planu')
    assert.equal(rodzajWidoku('/keystatic'), 'keystatic')
    assert.equal(rodzajWidoku('/keystatic/collection/posts/item/a'), 'keystatic')
})

test('aktywna pozycja: plany po rodzaju z zapytania, pulpit tylko dokładnie, podstrony panelu', () => {
    assert.equal(aktywna('/keystatic/plany?rodzaj=historyczny', '/keystatic/plany', '?rodzaj=historyczny'), true)
    assert.equal(aktywna('/keystatic/plany?rodzaj=cmentarz', '/keystatic/plany', '?rodzaj=historyczny'), false)
    assert.equal(aktywna('/keystatic/panel', '/keystatic/panel/zgloszenia', ''), false)
    assert.equal(aktywna('/keystatic/panel/zgloszenia', '/keystatic/panel/zgloszenia', ''), true)
    assert.equal(aktywna('/keystatic/collection/posts', '/keystatic/collection/posts/item/x', ''), true)
    // łatka spójności 25.12: formularz pozycji zaznacza swoją listę w menu
    assert.equal(aktywna('/keystatic/panel/lista/miejsca', '/keystatic/collection/miejsca/item/x', ''), true)
    assert.equal(aktywna('/keystatic/panel/lista/miejsca', '/keystatic/collection/miejsca/create', ''), true)
    assert.equal(aktywna('/keystatic/panel/lista/posts', '/keystatic/collection/miejsca/item/x', ''), false)
})

test('okruszek nad formularzem prowadzi do listy w panelu; adresy pozycji i nieznane kolekcje bez zmian', () => {
    assert.equal(listaZAdresuKeystatic('/keystatic/collection/miejsca'), '/keystatic/panel/lista/miejsca')
    assert.equal(listaZAdresuKeystatic('/keystatic/collection/miejsca/item/x'), null)
    assert.equal(listaZAdresuKeystatic('/keystatic/collection/miejsca/create'), null)
    assert.equal(listaZAdresuKeystatic('/keystatic/collection/nieznana'), null)
})

// Decyzja 22.11 (wariant A): panel ma własną ikonę karty – kapliczka serwisu + wyraźny ołówek w kolorze akcentu panelu
test('ikona panelu: osobny plik w app/keystatic, inny niż ikona serwisu, z ołówkiem w kolorze akcentu (oba motywy)', async () => {
    const fs = await import('node:fs')
    const panel = fs.readFileSync(new URL('../../app/keystatic/icon.svg', import.meta.url), 'utf8')
    const serwis = fs.readFileSync(new URL('../../app/icon.svg', import.meta.url), 'utf8')
    const css = fs.readFileSync(new URL('../../app/keystatic/panel.css', import.meta.url), 'utf8')
    assert.notEqual(panel, serwis)
    const akcenty = [...css.matchAll(/--pn-akcent:\s*(#[0-9a-f]{6})/gi)].map((m) => m[1].toLowerCase())
    assert.ok(akcenty.length >= 2 && akcenty.every((a) => panel.toLowerCase().includes(a)), `ikona w kolorach akcentu panelu ${akcenty.join(', ')}`)
    assert.match(panel, /prefers-color-scheme:dark/)
})
