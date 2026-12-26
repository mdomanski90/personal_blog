// Kalendarz rocznic – testy na osobach zmyślonych (lib/kalendarz/proba.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { adresKarty, nadajHaslo, KonfliktKalendarza, sprawdzDostep, uid, uniewaznijAdres, wczytajUstawienia, wskazaniePewne, wyborZ, wyczyscProby, zablokowany, zapiszNieudana, zastosujZmiane, zbudujPlik } from './dane'
import { opis, plikIcs, zawin } from './ics'
import { nowiWKregach, odznacz, poprawKregi, przelaczKrag, przelaczMalzonkow, zaznacz, type Zaznaczenie } from './kregi'
import { dopelniaczOpisu, miejscaWKregach, nazwaPary, opisPary, opisPokrewienstwa, skrocPra, pokrewienstwa } from './pokrewienstwo'
import { drzewoPrzykladowe, osoba, rodzina, stan, wybor } from './proba'
import { domyslne, kluczRocznicy, odczytajUstawienia, poprawPominiete, type UstawieniaKalendarza } from './ustawienia'
import { dzisWPolsce, okragla, pelnyDzien, policz, priorytet, przesun, wRoku, wydarzenia, zmarliWWyborze, type StanDrzewa, type Wybor } from './wydarzenia'

const OD = '2026-12-25', DO = przesun(OD, 400)
const L = (s: StanDrzewa, w: Wybor, od = OD, dO = DO) => wydarzenia(s, w, od, dO, 2026)
const kogo = (x: { osoby: string[] }[]) => [...new Set(x.flatMap((w) => w.osoby))].sort()
const zakres = (z: Partial<UstawieniaKalendarza['zakres']>) => ({ ...domyslne().zakres, ...z })
const rodzaje = (z: Partial<UstawieniaKalendarza['rodzaje']>) => ({ ...domyslne().rodzaje, ...z })

// ---------- żyjący ----------
test('żyjący bez zaznaczenia nigdy się nie pojawia – w żadnym rodzaju, zakresie ani po „dodaj mimo zakresu”', () => {
    const s = drzewoPrzykladowe(), zyja = ['ja', 'zona', 'syn', 'siostra', 'siostrzenica', 'matka', 'kuzyn']
    for (const z of [zakres({}), zakres({ tryb: 'krewni' }), zakres({ tryb: 'galaz', przodek: 'pradziadek' })]) {
        const x = L(s, wybor({ osoba: 'ja', zakres: z, dodane: zyja }))
        assert.deepEqual(kogo(x).filter((id) => zyja.includes(id)), [])
        assert.ok(x.length > 0 && x.every((w) => w.kalendarz === 'kartki'))
    }
})
test('zaznaczony żyjący: urodziny w kalendarzu „zyjacy”, także spoza zakresu; reszta żyjących dalej niewidoczna', () => {
    const x = L(drzewoPrzykladowe(), wybor({ zakres: zakres({ tryb: 'galaz', przodek: 'obcy' }), zyjacy: ['siostra'] })).filter((w) => w.kalendarz === 'zyjacy')
    assert.deepEqual(kogo(x), ['siostra'])
    assert.deepEqual([x[0].rodzaj, x[0].tytul, x[0].zdanie, x[0].lata], ['urodziny', 'Anna Przykładowa – 40. urodziny', 'Anna Przykładowa kończy 40 lat', null])
})
test('ślub z żyjącym: dopiero po zaznaczeniu każdego z żyjących; zmarły współmałżonek „tylko ja” też wymaga dodania', () => {
    const s = drzewoPrzykladowe(), slub = (w: Wybor) => L(s, w).filter((x) => x.rodzaj === 'rocznica_slubu' && x.kalendarz === 'zyjacy').map((x) => x.osoby.join('+'))
    assert.deepEqual(slub(wybor()), [])
    assert.deepEqual(slub(wybor({ zyjacy: ['ja'] })), [])
    assert.deepEqual(slub(wybor({ zyjacy: ['ja', 'zona'] })), ['ja+zona'])
    assert.deepEqual([...new Set(slub(wybor({ zyjacy: ['matka'] })))], ['ojciec+matka'])
    const u = stan([osoba('m', 'Jan', 'Ukryty', 'M', { ur: '1940-01-01', zm: '2000-01-01', w: 'ja' }), osoba('k', 'Ewa', 'Jawna', 'K', { ur: '1945-01-01' })], [rodzina('r1', 'm', 'k', [], '1965-05-05')])
    assert.deepEqual(L(u, wybor({ zyjacy: ['k'] })).map((x) => x.rodzaj), ['urodziny', 'urodziny'])
    assert.ok(L(u, wybor({ zyjacy: ['k'], dodane: ['m'] })).some((x) => x.rodzaj === 'rocznica_slubu'))
})
test('kto żyje: brak daty śmierci to nie „żyje” (próg 105 lat) ani „nie żyje” (młodsi i bez dat); nowy rok liczony od razu', () => {
    const s = stan([osoba('stary', 'Karol', 'Dawny', 'M', { ur: '1900-06-06' }), osoba('graniczny', 'Ewa', 'Graniczna', 'K', { ur: '1922-03-03' }), osoba('bez', 'Jan', 'Bezdatny', 'M', { zyje: 'auto' }),
        osoba('zgon', 'Iga', 'Zmarła', 'K', { ur: '1950-02-02', zm: true }), osoba('pogrzeb', 'Olga', 'Pochowana', 'K', { ur: '1951-02-02', pogrzeb: '2001-01-01' }), osoba('oznaczony', 'Leon', 'Oznaczony', 'M', { ur: '1952-02-02', zyje: 'nie' })])
    assert.deepEqual(kogo(L(s, wybor())), ['oznaczony', 'pogrzeb', 'stary', 'zgon'])
    assert.ok(kogo(wydarzenia(s, wybor(), '2027-01-01', '2027-12-31', 2027)).includes('graniczny'))
    // pogrzeb nie daje rocznicy śmierci
    assert.ok(!L(s, wybor()).some((x) => x.rodzaj === 'rocznica_smierci'))
})

// ---------- widoczność i zakres ----------
test('zmarli: publiczni i „dla bliskich” wchodzą, „tylko ja” dopiero po dodaniu, wyłączeni nigdy', () => {
    const s = stan([osoba('pub', 'A', 'Publiczny', 'M', { ur: '1900-01-01', zm: '1950-01-01' }), osoba('bli', 'B', 'Bliski', 'M', { ur: '1950-01-01', zm: '2020-01-01' }), osoba('taj', 'C', 'Tajny', 'M', { ur: '1900-01-01', zm: '1950-01-01', w: 'ja' })])
    assert.deepEqual([s.widocznosc('pub'), s.widocznosc('bli'), s.widocznosc('taj')], ['publiczne', 'bliscy', 'ja'])
    assert.deepEqual(kogo(L(s, wybor())), ['bli', 'pub'])
    assert.deepEqual(kogo(L(s, wybor({ dodane: ['taj'] }))), ['bli', 'pub', 'taj'])
    assert.deepEqual(kogo(L(s, wybor({ dodane: ['taj'], wylaczone: ['taj', 'pub'] }))), ['bli'])
})
test('zakres: krewni z liczbą pokoleń, linia prosta, gałąź, małżonkowie, lata urodzenia; bez wskazanej osoby – nikt', () => {
    const s = drzewoPrzykladowe(), kartki = (z: Partial<UstawieniaKalendarza['zakres']>, osobaOd: string | null = 'ja', wiecej = {}) => kogo(L(s, wybor({ osoba: osobaOd, zakres: zakres(z), ...wiecej })))
    assert.ok(kartki({}).includes('obcy'))
    assert.deepEqual(kartki({ tryb: 'krewni' }), ['babcia', 'dziadek', 'ojciec', 'prababcia', 'pradziadek', 'siostra-dziadka', 'stryj'])
    assert.deepEqual(kartki({ tryb: 'krewni', pokolenia: 2 }), ['babcia', 'dziadek', 'ojciec', 'stryj'])
    assert.deepEqual(kartki({ tryb: 'krewni', pokolenia: 2, boczni: false }), ['babcia', 'dziadek', 'ojciec'])
    assert.deepEqual(kartki({ tryb: 'krewni', pokolenia: 2 }, null), [])
    assert.deepEqual(kartki({ tryb: 'galaz', przodek: 'dziadek', malzonkowie: false }, null, { rodzaje: rodzaje({ rocznica_slubu: { wl: false, okragle: false } }) }), ['dziadek', 'ojciec', 'stryj'])
    assert.deepEqual(kartki({ tryb: 'galaz', przodek: 'dziadek', pokolenia: 0 }, null), ['babcia', 'dziadek'])
    assert.deepEqual(kartki({ urodzeniOd: 1905, urodzeniDo: 1907 }, null, { rodzaje: rodzaje({ rocznica_slubu: { wl: false, okragle: false } }) }), ['pradziadek'])
    assert.deepEqual(kartki({ tryb: 'krewni', pokolenia: 1 }, 'ja', { dodane: ['obcy'] }), ['obcy', 'ojciec'])
})
test('rodzaje osobno włączane i osobno „tylko okrągłe”', () => {
    const s = drzewoPrzykladowe()
    const bez = L(s, wybor({ zyjacy: ['ja'], rodzaje: rodzaje({ rocznica_urodzin: { wl: false, okragle: false }, urodziny: { wl: false, okragle: false } }) }))
    assert.deepEqual([...new Set(bez.map((x) => x.rodzaj))].sort(), ['rocznica_slubu', 'rocznica_smierci'])
    const okr = L(s, wybor({ rodzaje: rodzaje({ rocznica_urodzin: { wl: true, okragle: true } }) }))
    assert.ok(okr.filter((x) => x.rodzaj === 'rocznica_urodzin').every((x) => x.okragla))
    assert.ok(okr.some((x) => x.rodzaj === 'rocznica_smierci' && !x.okragla))
})

// ---------- daty ----------
test('daty niepełne, przybliżone, niepewne, przedziały i nieczytelne – bez rocznicy; chrzest nie zastępuje urodzenia', () => {
    for (const d of ['1906', '1906-12', '1906-12-26~', '1906-12-26?', '1906-12-26%', '../1906-12-26', '1906-12-26/..', '1906-12-01/1906-12-26', '190X', '1900-02-29', 'około 1906']) assert.equal(pelnyDzien({ id: 'x', rodzaj: 'urodzenie', data: d }), null, d)
    assert.deepEqual(pelnyDzien({ id: 'x', rodzaj: 'urodzenie', data: '1906-12-26' }), { rok: 1906, miesiac: 12, dzien: 26 })
    assert.deepEqual(L(stan([osoba('c', 'Zofia', 'Chrzczona', 'K', { chrzest: '1890-02-02' })]), wybor()), [])
})
test('29 lutego: w roku zwykłym 28 lutego, w przestępnym 29', () => {
    assert.equal(wRoku({ rok: 1908, miesiac: 2, dzien: 29 }, 2027), '2027-02-28')
    assert.equal(wRoku({ rok: 1908, miesiac: 2, dzien: 29 }, 2028), '2028-02-29')
    const x = L(drzewoPrzykladowe(), wybor()).find((w) => w.osoby[0] === 'prababcia' && w.rodzaj === 'rocznica_urodzin')!
    assert.deepEqual([x.dnia, x.lat, x.data.rok], ['2027-02-28', 119, 1908])
})
test('okno: od wczoraj do 400 dni naprzód włącznie; ta sama rocznica w dwóch latach; pierwszy rok bez rocznicy', () => {
    const s = stan([osoba('a', 'A', 'Test', 'M', { ur: '1900-12-24', zm: '1950-01-29' }), osoba('b', 'B', 'Test', 'M', { ur: '1900-12-23', zm: '1950-01-30' }), osoba('n', 'N', 'Test', 'M', { zyje: 'nie', zm: '2026-12-26' })])
    const dzis = '2026-12-25', x = L(s, wybor(), przesun(dzis, -1), przesun(dzis, 400)).map((w) => `${w.osoby[0]}:${w.dnia}`)
    assert.deepEqual(x, ['a:2026-12-24', 'a:2027-01-29', 'b:2027-01-30', 'b:2027-12-23', 'a:2027-12-24', 'n:2027-12-26', 'a:2028-01-29'])
})
test('dzień bieżący według Polski, nie UTC', () => {
    assert.equal(dzisWPolsce(new Date('2026-12-31T23:30:00Z')), '2027-01-01')
    assert.equal(dzisWPolsce(new Date('2026-06-30T21:59:00Z')), '2026-06-30')
})
test('rozwód: małżeństwo bez rocznicy ślubu', () => {
    const o = [osoba('m', 'Jan', 'Test', 'M', { ur: '1900-01-01', zm: '1970-01-01' }), osoba('k', 'Ewa', 'Test', 'K', { ur: '1901-01-01', zm: '1971-01-01' })]
    const sluby = (r: boolean) => L(stan(o, [rodzina('r1', 'm', 'k', [], '1925-05-05', r)]), wybor()).filter((x) => x.rodzaj === 'rocznica_slubu').length
    assert.deepEqual([sluby(false), sluby(true)], [1, 0])
})
test('zmiana daty w drzewie zmienia kalendarz', () => {
    const dni = (d: string) => L(stan([osoba('a', 'A', 'Test', 'M', { ur: d, zm: true })]), wybor()).map((x) => x.dnia)
    assert.deepEqual(dni('1906-03-05'), ['2027-03-05'])
    assert.deepEqual(dni('1906-03-06'), ['2027-03-06'])
})

// ---------- teksty i pokrewieństwo ----------
test('zdania: forma męska i żeńska, bez płci – bez czasownika; lata tylko przy obu datach; bez kropki na końcu', () => {
    const s = stan([osoba('m', 'Józef', 'Przykładowy', 'M', { ur: '1906-12-26', zm: '1981-01-02' }), osoba('k', 'Maria', 'Wzorcowa', 'K', { ur: '1840~', zm: '1912-01-03' }), osoba('u', 'Nn', 'Testowe', 'U', { ur: '1900-01-04', zm: true })], [rodzina('r1', 'm', 'k', [], '1930-01-05')])
    const x = L(s, wybor(), '2027-01-01', '2027-12-31'), z = (id: string, r: string) => x.find((w) => w.osoby[0] === id && w.rodzaj === r)!
    assert.equal(z('m', 'rocznica_urodzin').zdanie, 'urodził się Józef Przykładowy')
    assert.equal(z('m', 'rocznica_smierci').tytul, 'Józef Przykładowy – 46. rocznica śmierci')
    assert.equal(z('m', 'rocznica_smierci').lata, '1906–1981')
    assert.deepEqual([z('k', 'rocznica_smierci').zdanie, z('k', 'rocznica_smierci').lata], ['zmarła Maria Przykładowa z d. Wzorcowa', 'ok. 1840–1912'])
    assert.deepEqual([z('u', 'rocznica_urodzin').zdanie, z('u', 'rocznica_urodzin').lata], ['rocznica urodzin: Nn Testowe', null])
    assert.deepEqual([z('m', 'rocznica_slubu').zdanie, z('m', 'rocznica_slubu').lata], ['pobrali się Józef Przykładowy i Maria Wzorcowa', null])
    assert.ok(x.every((w) => !w.zdanie.endsWith('.')))
    const wiek = (ur: string) => L(stan([osoba('a', 'Ola', 'Test', 'K', { ur })]), wybor({ zyjacy: ['a'] }), '2027-01-01', '2027-12-31')[0].zdanie
    assert.deepEqual(['2026-05-05', '2024-05-05', '2015-05-05', '1984-05-05', '1986-05-05'].map(wiek), ['Ola Test kończy 1 rok', 'Ola Test kończy 3 lata', 'Ola Test kończy 12 lat', 'Ola Test kończy 43 lata', 'Ola Test kończy 41 lat'])
})
test('pokrewieństwo: stopnie i nazwy, pary, małżonkowie krewnych bez nazwy, obcy poza wynikiem', () => {
    const s = drzewoPrzykladowe(), p = pokrewienstwa({ osoby: s.drzewo.osoby, relacje: s.relacje }, 'ja'), n = (id: string) => { const x = p.get(id); return x ? `${x.stopien} ${x.nazwa}` : null }
    assert.deepEqual(Object.fromEntries(['ja', 'ojciec', 'matka', 'syn', 'zona', 'siostra', 'dziadek', 'babcia', 'stryj', 'pradziadek', 'prababcia', 'siostrzenica', 'kuzyn', 'siostra-dziadka', 'obcy'].map((x) => [x, n(x)])), {
        ja: '0 null', ojciec: '1 ojciec', matka: '1 matka', syn: '1 syn', zona: '1 żona', siostra: '2 siostra', dziadek: '2 dziadek', babcia: '2 babcia', stryj: '3 stryj', pradziadek: '3 pradziadek', prababcia: '3 prababcia',
        siostrzenica: '3 siostrzenica', kuzyn: '4 kuzyn', 'siostra-dziadka': '4 siostra dziadka', obcy: null,
    })
    assert.deepEqual([nazwaPary(p.get('ojciec'), p.get('matka')), nazwaPary(p.get('dziadek'), p.get('babcia')), nazwaPary(p.get('pradziadek'), p.get('prababcia')), nazwaPary(p.get('siostra'), undefined)], ['rodzice', 'dziadkowie', 'pradziadkowie', null])
    const q = stan([osoba('ja', 'A', 'T', 'M'), osoba('o', 'B', 'T', 'M'), osoba('m', 'C', 'T', 'K'), osoba('m2', 'D', 'T', 'K'), osoba('b', 'E', 'T', 'M'), osoba('w', 'F', 'T', 'M'), osoba('bm', 'G', 'T', 'K'), osoba('zb', 'H', 'T', 'K')],
        [rodzina('r1', 'o', 'm', ['ja']), rodzina('r2', 'o', 'm2', ['b']), rodzina('r3', undefined, 'bm', ['m', 'w']), rodzina('r4', 'b', 'zb')])
    const r = pokrewienstwa({ osoby: q.drzewo.osoby, relacje: q.relacje }, 'ja')
    assert.deepEqual([r.get('b'), r.get('w'), r.get('zb')], [{ stopien: 2, nazwa: 'brat przyrodni', opis: 'brat przyrodni', krewny: true, krag: { krag: 'r0', malzonek: false } }, { stopien: 3, nazwa: 'wuj', opis: 'wuj', krewny: true, krag: { krag: 'r1', malzonek: false } }, { stopien: 3, nazwa: null, opis: 'żona brata przyrodniego', krewny: false, krag: { krag: 'r0', malzonek: true } }])
})
test('opis do panelu: dalsi krewni, małżonkowie i pary; do pliku kalendarza nie trafia', () => {
    // ja ← ojciec ← dziadek ← pradziadek; siostra dziadka → syn → córka; brat ojca z żoną; wnuk mojego brata
    const s = stan([osoba('ja', 'A', 'T', 'M'), osoba('o', 'B', 'T', 'M'), osoba('d', 'C', 'T', 'M'), osoba('p', 'D', 'T', 'M'), osoba('sd', 'E', 'T', 'K'), osoba('msd', 'F', 'T', 'M'), osoba('ssd', 'G', 'T', 'M'), osoba('csd', 'H', 'T', 'K', { ur: '1900-01-01', zm: '1950-02-02' }), osoba('st', 'I', 'T', 'M'), osoba('zst', 'J', 'T', 'K'), osoba('br', 'K', 'T', 'M'), osoba('bs', 'L', 'T', 'K'), osoba('wn', 'M', 'T', 'M'), osoba('u', 'N', 'T', 'U'), osoba('obcy', 'O', 'T', 'M')],
        [rodzina('r1', 'o', undefined, ['ja', 'br']), rodzina('r2', 'd', undefined, ['o', 'st']), rodzina('r3', 'p', undefined, ['d', 'sd']), rodzina('r4', 'msd', 'sd', ['ssd', 'u']), rodzina('r5', 'ssd', undefined, ['csd']), rodzina('r6', 'st', 'zst'), rodzina('r7', 'br', undefined, ['bs']), rodzina('r8', undefined, 'bs', ['wn'])])
    const p = pokrewienstwa({ osoby: s.drzewo.osoby, relacje: s.relacje }, 'ja')
    assert.deepEqual(['ja', 'sd', 'msd', 'ssd', 'csd', 'zst', 'bs', 'wn', 'u', 'obcy'].map((x) => p.get(x)?.opis), ['ta osoba', 'siostra dziadka', 'mąż siostry dziadka', 'syn siostry dziadka', 'wnuczka siostry dziadka', 'żona stryja', 'bratanica', 'wnuk brata', 'spokrewnienie, stopień 5', undefined])
    assert.deepEqual([opisPary(p.get('st'), p.get('zst')), opisPary(p.get('msd'), p.get('sd')), opisPary(p.get('obcy'), undefined)], ['stryj z żoną', 'siostra dziadka z mężem', null])
    assert.deepEqual(['pradziadek', 'praprababcia', 'mąż kuzynki', 'siostra przyrodnia'].map(dopelniaczOpisu), ['pradziadka', 'praprababci', 'męża kuzynki', 'siostry przyrodniej'])
    const w = L(s, wybor({ osoba: 'ja' })).find((x) => x.osoby[0] === 'csd')!
    assert.deepEqual([w.ktoTo, w.pokrewienstwo], ['wnuczka siostry dziadka', null])
    assert.ok(!zbudujPlik(s, U(), wybor({ osoba: 'ja' }), 'kartki', TERAZ, () => null).includes('wnuczka'))
})
test('nazwiska: żona z rodem i nazwiskiem męża, przy ślubie nazwisko rodowe', () => {
    const s = stan([osoba('m', 'Jan', 'Nowak', 'M', { ur: '1900-01-01', zm: '1970-01-02' }), osoba('k', 'Anna', 'Kowalska', 'K', { ur: '1901-01-03', zm: '1971-01-04' })], [rodzina('r1', 'm', 'k', [], '1925-01-05')])
    assert.deepEqual(L(s, wybor(), '2027-01-01', '2027-12-31').map((x) => x.zdanie), ['urodził się Jan Nowak', 'zmarł Jan Nowak', 'urodziła się Anna z Kowalskich Nowak', 'zmarła Anna z Kowalskich Nowak', 'pobrali się Jan Nowak i Anna Kowalska'])
})
test('wykluczanie pojedynczej rocznicy: tylko ona znika; ślub bez względu na kolejność osób; poprawka daty nie przywraca', () => {
    const s = drzewoPrzykladowe(), ile = (w: Wybor) => L(s, w).map((x) => kluczRocznicy(x.rodzaj, x.osoby))
    const k = ['rocznica_smierci:dziadek', kluczRocznicy('rocznica_slubu', ['babcia', 'dziadek'])], po = ile(wybor({ pominiete: k }))
    assert.equal(k[1], 'rocznica_slubu:babcia+dziadek')
    assert.ok(k.every((x) => ile(wybor()).includes(x) && !po.includes(x)) && po.includes('rocznica_urodzin:dziadek') && po.includes('rocznica_smierci:babcia'))
    assert.deepEqual(poprawPominiete(['rocznica_smierci:jan-testowy-1900', 'rocznica_slubu:a+b', 'inne:a', 'rocznica_slubu:a+b+c', 'rocznica_slubu:', 'rocznica_smierci:../x', 5, 'rocznica_slubu:a+b']), ['rocznica_smierci:jan-testowy-1900', 'rocznica_slubu:a+b'])
    // zapis bez pola (stara karta panelu) nie kasuje wykluczeń
    const z = { rodzaje: {}, osoba: null, zakres: {}, zyjacy: [], dodane: [], wylaczone: [] }
    assert.deepEqual([zastosujZmiane(U({ pominiete: k }), z, new Map(), '').pominiete, zastosujZmiane(U({ pominiete: k }), { ...z, pominiete: [] }, new Map(), '').pominiete], [k, []])
})
/** ja ← rodzice ← dziadek; brat dziadka z żoną, ich syn z żoną i wnuk; żona, jej matka i brat – wszyscy zmyśleni, żyją poza dziadkiem */
const drzewoKregow = () => {
    const o = (id: string, pl: 'M' | 'K', x = {}) => osoba(id, id, 'Testowy', pl, { ur: '1980-05-05', zyje: 'tak', ...x })
    return stan([o('ja', 'M'), o('zona', 'K'), o('tesciowa', 'K'), o('szwagier', 'M'), o('ojciec', 'M'), o('dziadek', 'M', { ur: '1930-01-01', zm: '1990-01-01', zyje: 'nie' }), o('pradziadek', 'M', { ur: '1900-01-01', zm: '1960-01-01', zyje: 'nie' }), o('brat-dz', 'M'), o('zona-br', 'K'), o('syn-br', 'M'), o('synowa-br', 'K'), o('wnuk-br', 'M'), o('obcy', 'M')],
        [rodzina('r1', 'ojciec', undefined, ['ja']), rodzina('r2', 'dziadek', undefined, ['ojciec']), rodzina('r3', 'pradziadek', undefined, ['dziadek', 'brat-dz']), rodzina('r4', 'brat-dz', 'zona-br', ['syn-br']), rodzina('r5', 'syn-br', 'synowa-br', ['wnuk-br']), rodzina('r6', 'ja', 'zona'), rodzina('r7', undefined, 'tesciowa', ['zona', 'szwagier'])])
}
test('kręgi: brat dziadka z żoną tak, ich dzieci i wnuki nie; odznaczanie, małżonkowie, wyłączenie kręgu', () => {
    const s = drzewoKregow(), m = miejscaWKregach({ osoby: s.drzewo.osoby, relacje: s.relacje }, 'ja')
    const zyja = new Set([...s.drzewo.osoby.keys()].filter((id) => !['dziadek', 'pradziadek'].includes(id)))
    assert.deepEqual(Object.fromEntries([...m].map(([id, x]) => [id, x.krag + (x.malzonek ? '+' : '')])), { ja: 'ja', zona: 'malzonek', ojciec: 'p1', dziadek: 'p2', pradziadek: 'p3', 'brat-dz': 'r2', 'zona-br': 'r2+', 'syn-br': 'd2', 'synowa-br': 'd2+', 'wnuk-br': 'w2', tesciowa: 'tesciowie', szwagier: 'szwagrowie' })
    assert.deepEqual([m.get('tesciowa')!.opis, m.get('szwagier')!.opis, m.get('zona-br')!.opis], ['matka żony', 'brat żony', 'żona brata dziadka'])
    const pusto: Zaznaczenie = { zyjacy: [], kregiZyjacych: { wlaczone: [], malzonkowie: true, pomijani: [] } }
    const a = przelaczKrag(pusto, 'r2', m, zyja)
    assert.deepEqual(a.zyjacy.sort(), ['brat-dz', 'zona-br'])
    // w kalendarzu są dokładnie zaznaczeni
    assert.deepEqual(kogo(L(s, wybor({ osoba: 'ja', zyjacy: a.zyjacy })).filter((x) => x.rodzaj === 'urodziny')), ['brat-dz', 'zona-br'])
    const bezZon = przelaczMalzonkow(a, m, zyja)
    assert.deepEqual([bezZon.zyjacy, przelaczMalzonkow(bezZon, m, zyja).zyjacy.sort()], [['brat-dz'], ['brat-dz', 'zona-br']])
    assert.deepEqual(przelaczKrag(a, 'r2', m, zyja).zyjacy, [])
    // odznaczona osoba jest pomijana, krąg zostaje, panel o nią nie pyta; ponowne zaznaczenie zdejmuje pominięcie
    const o = odznacz(a, ['zona-br'], m)
    assert.deepEqual([o.zyjacy, o.kregiZyjacych.wlaczone, o.kregiZyjacych.pomijani, nowiWKregach(o, m, zyja)], [['brat-dz'], ['r2'], ['zona-br'], []])
    assert.deepEqual(zaznacz(o, ['zona-br']).kregiZyjacych.pomijani, [])
    assert.deepEqual(poprawKregi(['r2', 'r9', 5, 'r2', 'p1']), ['r2', 'p1'])
})
test('kręgi: ktoś nowy w drzewie nie trafia do kalendarza sam – panel o niego pyta', () => {
    const s = drzewoKregow(), m = () => miejscaWKregach({ osoby: s.drzewo.osoby, relacje: s.relacje }, 'ja'), a = przelaczKrag({ zyjacy: [], kregiZyjacych: { wlaczone: [], malzonkowie: true, pomijani: [] } }, 'r2', m(), new Set(['brat-dz', 'zona-br']))
    const n = stan([...s.drzewo.osoby.values(), osoba('siostra-dz', 'Nowa', 'Testowa', 'K', { ur: '1940-03-03', zyje: 'tak' })], [...s.drzewo.rodziny.values()].map((f) => (f.id === 'r3' ? { ...f, dzieci: [...f.dzieci, 'siostra-dz'] } : f)))
    const mn = miejscaWKregach({ osoby: n.drzewo.osoby, relacje: n.relacje }, 'ja')
    assert.deepEqual(nowiWKregach(a, mn, new Set(['brat-dz', 'zona-br', 'siostra-dz'])), ['siostra-dz'])
    assert.ok(!kogo(L(n, wybor({ osoba: 'ja', zyjacy: a.zyjacy }))).includes('siostra-dz'))
})
test('dalekie pokolenia: liczba zamiast „prapra…” na ekranie i zgodna z liczbą pokoleń; w pliku pełne słowo', () => {
    assert.deepEqual(['prababcia', 'praprababcia', 'praprapradziadek', 'brat prapraprapradziadka', 'praprapradziadkowie', 'żona syna brata prapraprababci', 'prapraprawnuczka siostry'].map(skrocPra),
        ['prababcia', 'praprababcia', '3×pradziadek', 'brat 4×pradziadka', '3×pradziadkowie', 'żona syna brata 3×prababci', '3×prawnuczka siostry'])
    // łańcuch matek m1…m9 nad „ja”: m2 = babcia, m3 = prababcia (1), więc m9 ma „pra” siedem razy
    const o = [osoba('ja', 'Ja', 'Testowy', 'M', { ur: '1990-01-01', zyje: 'tak' }), ...Array.from({ length: 9 }, (_, i) => osoba(`m${i + 1}`, `M${i + 1}`, 'Testowa', 'K', { ur: `${1960 - 30 * i}-02-03`, zm: `${2020 - 30 * i}-04-05`, zyje: 'nie' }))]
    const s = stan(o, Array.from({ length: 9 }, (_, i) => rodzina(`r${i}`, undefined, `m${i + 1}`, [i ? `m${i}` : 'ja']))), m = miejscaWKregach({ osoby: s.drzewo.osoby, relacje: s.relacje }, 'ja')
    assert.deepEqual([2, 3, 4, 5, 9].map((n) => m.get(`m${n}`)!.opis), ['babcia', 'prababcia', 'praprababcia', '3×prababcia', '7×prababcia'])
    const w = L(s, wybor({ osoba: 'ja' })).find((x) => x.osoby[0] === 'm9')!
    assert.deepEqual([w.ktoTo, w.pokrewienstwo], ['7×prababcia', `${'pra'.repeat(7)}babcia`])
})
test('pokrewieństwo na karcie osoby: opis względem osoby z konta; dla siebie, obcych i nieznanych – nic', () => {
    const s = drzewoKregow(), d = { osoby: s.drzewo.osoby, relacje: s.relacje }, o = (ja: string, id: string) => opisPokrewienstwa(d, ja, id)
    assert.deepEqual([o('ja', 'brat-dz'), o('ja', 'zona-br'), o('ja', 'tesciowa'), o('ja', 'ja'), o('ja', 'obcy'), o('nie-ma', 'ja'), o('ja', 'nie-ma')], ['brat dziadka', 'żona brata dziadka', 'matka żony', null, null, null, null])
})
test('kręgi zmarłych jako zakres: działają od razu, bez wskazanej osoby – nikt; żyjący z kręgu dalej niewidoczni', () => {
    const s = drzewoKregow(), k = (kregi: string[], osobaOd: string | null = 'ja') => kogo(L(s, wybor({ osoba: osobaOd, zakres: zakres({ tryb: 'kregi', kregi }) })))
    assert.deepEqual([k(['p2']), k(['p2', 'p3', 'r2', 'd2']), k(['r2']), k([]), k(['p2'], null)], [['dziadek'], ['dziadek', 'pradziadek'], [], [], []])
})
test('lista zmarłych objętych wyborem: także bez pełnej daty; bez żyjących, wyłączonych i „tylko ja”, dopóki nie dodano z nazwiska', () => {
    const s = drzewoKregow(), o = (id: string, x = {}) => osoba(id, id, 'Testowy', 'M', { ur: '1900', zm: '1950', zyje: 'nie', ...x })
    const n = stan([...s.drzewo.osoby.values(), o('bez-dnia'), o('tylko-ja', { w: 'ja' })], [...s.drzewo.rodziny.values()])
    const L = (x: Parameters<typeof wybor>[0]) => [...zmarliWWyborze(n, wybor(x), 2026)].sort()
    assert.ok(L({ osoba: 'ja', zakres: zakres({ tryb: 'cale' }) }).includes('bez-dnia'))
    for (const id of ['ja', 'brat-dz', 'tylko-ja']) assert.ok(!L({ osoba: 'ja', zakres: zakres({ tryb: 'cale' }) }).includes(id), id)
    assert.deepEqual(L({ osoba: 'ja', zakres: zakres({ tryb: 'kregi', kregi: ['p2', 'r2'] }) }), ['dziadek'])
    assert.deepEqual(L({ osoba: 'ja', zakres: zakres({ tryb: 'kregi', kregi: ['p2'] }), dodane: ['tylko-ja'], wylaczone: ['dziadek'] }), ['tylko-ja'])
})
test('kolejność: najpierw okrągłe, potem bliższe pokrewieństwo; numery 1…n bez powtórzeń, osobno w każdym kalendarzu', () => {
    assert.deepEqual([1, 10, 25, 40, 75, 100, 119, 125].map(okragla), [false, true, true, true, true, true, false, true])
    assert.deepEqual([[true, 2], [true, 3], [true, 6], [true, 7], [true, 99], [false, 1], [false, 4], [false, 5], [false, 9], [false, 99]].map(([o, st]) => priorytet(o as boolean, st as number)), [1, 2, 3, 4, 4, 5, 6, 7, 8, 9])
    const x = L(drzewoPrzykladowe(), wybor({ osoba: 'ja', zyjacy: ['siostra'] })).filter((w) => w.dnia === '2027-01-15')
    assert.deepEqual(x.filter((w) => w.kalendarz === 'kartki').map((w) => [w.kolejnosc, w.osoby[0], w.lat, w.priorytet]), [[1, 'dziadek', 75, 1], [2, 'ojciec', 7, 5], [3, 'stryj', 72, 6], [4, 'stryj', 38, 6], [5, 'siostra-dziadka', 95, 6], [6, 'siostra-dziadka', 37, 6]])
    assert.deepEqual(x.filter((w) => w.kalendarz === 'zyjacy').map((w) => [w.kolejnosc, w.osoby[0]]), [[1, 'siostra']])
})
test('liczby: wydarzenia, średnia, najwięcej w dniu, dni puste', () => {
    assert.deepEqual(policz([{ dnia: '2027-01-01' }, { dnia: '2027-01-01' }, { dnia: '2027-01-03' }, { dnia: '2027-02-01' }], '2027-01-01', 10), { wydarzen: 3, srednio: 0.3, najwiecej: 2, dniNajwiecej: ['2027-01-01'], dniPustych: 8, dni: 10 })
    assert.deepEqual(policz([], '2027-01-01', 30), { wydarzen: 0, srednio: 0, najwiecej: 0, dniNajwiecej: [], dniPustych: 30, dni: 30 })
})

// ---------- plik ----------
const U = (z: Partial<UstawieniaKalendarza> = {}): UstawieniaKalendarza => ({ ...domyslne(), klucz: 'ab'.repeat(32), ...z })
const TERAZ = new Date('2026-12-25T20:00:00Z')
const rozwin = (t: string) => t.replace(/\r\n /g, '').split('\r\n')

test('plik: CRLF, wiersze do 75 bajtów bez spacji na końcu, znaki specjalne, DTSTAMP, bez RRULE; pusty – poprawny kalendarz', () => {
    const s = stan([osoba('a', 'Jan, zwany; „Sową”\\', 'Przykładowski-Wzorcowy z Bardzo Długim Nazwiskiem Żółtodziób', 'M', { ur: '1906-12-26', zm: '1981-03-04' })])
    const t = zbudujPlik(s, U(), wybor(), 'kartki', TERAZ, () => 'OS-0001')
    assert.ok(!/[^\r]\n|\r[^\n]/.test(t) && t.endsWith('END:VCALENDAR\r\n'))
    for (const w of t.split('\r\n')) assert.ok(Buffer.byteLength(w) <= 75 && !w.endsWith(' '), w)
    const w = rozwin(t)
    assert.ok(w.includes('SUMMARY:Jan\\, zwany\\; „Sową”\\\\ Przykładowski-Wzorcowy z Bardzo Długim Nazwiskiem Żółtodziób – 120. rocznica urodzin'))
    assert.equal(w.filter((x) => x === 'BEGIN:VEVENT').length, w.filter((x) => x === 'DTSTAMP:20261225T200000Z').length)
    assert.ok(w.includes('DTSTART;VALUE=DATE:20261226') && w.includes('DTEND;VALUE=DATE:20261227') && w.includes('X-WR-CALNAME:Rocznice kartki') && !t.includes('RRULE'))
    const pusty = zbudujPlik(stan([]), U(), wybor(), 'zyjacy', TERAZ, () => null)
    assert.deepEqual(pusty.split('\r\n').slice(0, 2).concat(pusty.split('\r\n').slice(-3)), ['BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Rocznice żyjący', 'END:VCALENDAR', ''])
    assert.deepEqual(zawin('a'.repeat(80)).map((x) => x.length), [75, 6])
})
test('DESCRIPTION: pola stałe zawsze, pozostałe gdy są; dwa kalendarze rozłączne; żadnych miejsc, notatek, zdjęć', () => {
    const s = drzewoPrzykladowe()
    s.drzewo.osoby.set('pradziadek', { ...s.drzewo.osoby.get('pradziadek')!, notatki: 'TAJNA-NOTATKA', portret: { plik: 'portret-x.jpg' }, zdarzenia: s.drzewo.osoby.get('pradziadek')!.zdarzenia.map((z) => ({ ...z, miejsce: 'TAJNE-MIEJSCE' })) })
    const w = wybor({ osoba: 'ja', zyjacy: ['siostra'] }), k = zbudujPlik(s, U(), w, 'kartki', TERAZ, (id) => (id === 'pradziadek' ? 'OS-0007' : null)), z = zbudujPlik(s, U(), w, 'zyjacy', TERAZ, () => null)
    const opisy = (t: string) => rozwin(t).filter((x) => x.startsWith('DESCRIPTION:')).map((x) => x.slice(12).split('\\n').map((y) => y.split(': ')[0]))
    for (const o of [...opisy(k), ...opisy(z)]) {
        assert.deepEqual(o.slice(0, 5), ['rodzaj', 'rok', 'lat', 'zdanie', 'kolejnosc'])
        assert.ok(o.slice(5).every((x) => ['lata', 'pokrewienstwo', 'karta', 'karta2'].includes(x)))
    }
    assert.ok(rozwin(k).some((x) => x.includes('rodzaj: rocznica_urodzin\\nrok: 1906\\nlat: 120\\nzdanie: urodził się Józef Przykładowy\\nkolejnosc: 1\\nlata: 1906–1981\\npokrewienstwo: pradziadek\\nkarta: https://odniepamieci.pl/k/OS-0007')))
    assert.ok(!k.includes('Anna Przykładowa') && z.includes('Anna Przykładowa') && !z.includes('Józef'))
    assert.ok(!/TAJN|portret|\/pliki\//.test(k + z))
})
test('karta: publiczna z numerem – krótki adres, „dla bliskich” – /osoby/…, „tylko ja” – brak; ślub ma dwie', () => {
    const w: Record<string, 'publiczne' | 'bliscy' | 'ja'> = { p: 'publiczne', q: 'publiczne', b: 'bliscy', t: 'ja' }, s = { widocznosc: (id: string) => w[id] }
    assert.deepEqual(['p', 'q', 'b', 't'].map((id) => adresKarty(s, id, (x) => (x === 'q' ? null : 'OS-0001'))), ['https://odniepamieci.pl/k/OS-0001', 'https://odniepamieci.pl/osoby/q', 'https://odniepamieci.pl/osoby/b', null])
    const slub = L(drzewoPrzykladowe(), wybor()).find((x) => x.rodzaj === 'rocznica_slubu')!
    assert.match(opis(slub, (id) => `adres/${id}`), /karta: adres\/\w+\nkarta2: adres\/\w+$/)
    assert.match(opis(slub, (id) => (id === slub.osoby[0] ? null : `adres/${id}`)), /kolejnosc: \d+\nkarta2: /)
})
test('UID: stały, bez nazwiska i identyfikatora osoby, różny dla rodzaju i roku; ślub – z pary osób, nie z numeru rodziny', () => {
    const s = (nr: string) => stan([osoba('jan-testowy-1900', 'Jan', 'Testowy', 'M', { ur: '1900-01-02', zm: '1970-01-02' }), osoba('ewa-testowa-1901', 'Ewa', 'Testowa', 'K', { zyje: 'nie' })], [rodzina(nr, 'jan-testowy-1900', 'ewa-testowa-1901', [], '1925-05-05')])
    const uidy = (nr: string, klucz = 'ab'.repeat(32)) => L(s(nr), wybor()).map((x) => uid(klucz, x))
    assert.deepEqual(uidy('r1'), uidy('r77'))
    assert.equal(new Set(uidy('r1')).size, uidy('r1').length)
    assert.ok(uidy('r1').every((x) => /^[oz]-[a-f0-9]{16}-(rocznica_urodzin|rocznica_smierci|rocznica_slubu)-20\d\d@odniepamieci\.pl$/.test(x)))
    assert.notDeepEqual(uidy('r1'), uidy('r1', 'cd'.repeat(32)))
    assert.ok(plikIcs([], { nazwa: 'x', teraz: TERAZ, uid: () => '', karta: () => null }).length > 0)
})

// ---------- ustawienia, hasła, limit ----------
const naglowek = (h: string, u = 'kalendarz') => `Basic ${Buffer.from(`${u}:${h}`).toString('base64')}`
const katalog = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kalendarz-'))
const naDysku = (k: string) => fs.readFileSync(path.join(k, 'content', '_panel', 'kalendarz.json'), 'utf8')

test('hasło: 256 bitów, w pliku tylko skrót; wymiana unieważnia poprzednie; unieważniony adres nie istnieje', () => {
    const k = katalog()
    try {
        const a = nadajHaslo('kartki', 0, k), id = a.ustawienia.adresy.kartki!.id
        assert.equal(Buffer.from(a.haslo, 'base64url').length, 32)
        assert.ok(!naDysku(k).includes(a.haslo) && !id.includes(a.haslo))
        assert.equal(fs.statSync(path.join(k, 'content', '_panel', 'kalendarz.json')).mode & 0o007, 0)
        const d = (h: string | null) => sprawdzDostep(wczytajUstawienia(k), id, h).stan
        assert.deepEqual([d(null), d(naglowek(a.haslo)), d(naglowek('zle')), d(naglowek(a.haslo, 'ktos')), d('Bearer x'), d('Basic !!!')], ['haslo', 'ok', 'brak', 'brak', 'brak', 'brak'])
        assert.equal(sprawdzDostep(wczytajUstawienia(k), 'nieznany00', null).stan, 'brak')
        const b = nadajHaslo('kartki', 1, k)
        assert.equal(b.ustawienia.adresy.kartki!.id, id)
        assert.deepEqual([d(naglowek(a.haslo)), d(naglowek(b.haslo))], ['brak', 'ok'])
        const c = nadajHaslo('zyjacy', 2, k)
        assert.equal(d(naglowek(c.haslo)), 'brak') // hasło jednego kalendarza nie otwiera drugiego
        assert.throws(() => uniewaznijAdres('kartki', 1, k), KonfliktKalendarza)
        uniewaznijAdres('kartki', 3, k)
        assert.deepEqual([d(null), d(naglowek(b.haslo))], ['brak', 'brak'])
    } finally { fs.rmSync(k, { recursive: true }) }
})
test('plik uszkodzony: błąd zamiast ustawień domyślnych – nic nie zostaje nadpisane', () => {
    const k = katalog()
    try {
        fs.mkdirSync(path.join(k, 'content', '_panel'), { recursive: true })
        fs.writeFileSync(path.join(k, 'content', '_panel', 'kalendarz.json'), '{ uszkodzony')
        assert.throws(() => wczytajUstawienia(k)); assert.throws(() => nadajHaslo('kartki', 0, k))
        assert.equal(naDysku(k), '{ uszkodzony')
    } finally { fs.rmSync(k, { recursive: true }) }
    assert.deepEqual(odczytajUstawienia({ zyjacy: ['ja', { id: 'x' }, { id: '../x', odcisk: '', import: '' }], zakres: { tryb: 'inne', pokolenia: -1 }, adresy: { kartki: { id: 'x', skrot: 'y' } } }), domyslne())
})
test('limit prób: po 10 nieudanych w kwadrans adres zablokowany, potem znów działa; inny adres bez zmian', () => {
    wyczyscProby()
    const t = 1_000_000
    for (let i = 0; i < 9; i++) zapiszNieudana('1.1.1.1', t + i)
    assert.equal(zablokowany('1.1.1.1', t + 10), false)
    zapiszNieudana('1.1.1.1', t + 10)
    assert.deepEqual([zablokowany('1.1.1.1', t + 11), zablokowany('2.2.2.2', t + 11), zablokowany('1.1.1.1', t + 16 * 60_000)], [true, false, false])
    wyczyscProby()
})
test('ponowny import: identyfikator przejęty przez inną osobę wstrzymuje zgodę do potwierdzenia; wyłączenie zostaje', () => {
    const anna = osoba('jan-test-1980-2', 'Jan', 'Test', 'M', { ur: '1980-01-01' }), obcy = osoba('jan-test-1980-2', 'Jan', 'Test', 'M', { ur: '1980-09-09' })
    const m = (o: ReturnType<typeof osoba>) => new Map([[o.id, o]]), id = [anna.id]
    const u = zastosujZmiane(U(), { ...domyslne(), zyjacy: id, wylaczone: id, dodane: [], rodzaje: {}, zakres: {}, osoba: null }, m(anna), 'import-1')
    assert.deepEqual([...wyborZ(u, m(anna), 'import-1').zyjacy], id)
    // poprawka daty w panelu (ten sam import) niczego nie wstrzymuje; nowy import z tą samą osobą też nie
    assert.ok(wskazaniePewne(u.zyjacy[0], obcy, u.klucz, 'import-1') && wskazaniePewne(u.zyjacy[0], anna, u.klucz, 'import-2'))
    const po = wyborZ(u, m(obcy), 'import-2')
    assert.deepEqual([[...po.zyjacy], [...po.wylaczone]], [[], id])
    const zmiana = { ...domyslne(), zyjacy: id, wylaczone: [], dodane: [] }
    assert.deepEqual([...wyborZ(zastosujZmiane(u, zmiana, m(obcy), 'import-2'), m(obcy), 'import-2').zyjacy], []) // zwykły zapis nie potwierdza po cichu
    assert.deepEqual([...wyborZ(zastosujZmiane(u, { ...zmiana, potwierdzone: id }, m(obcy), 'import-2'), m(obcy), 'import-2').zyjacy], id)
})
