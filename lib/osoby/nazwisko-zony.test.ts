import { test } from 'node:test'
import assert from 'node:assert/strict'
import { osoba, rodzina, stan } from '../kalendarz/proba'
import { dopelniaczRodu, nazwaZRodem } from './nazwisko-zony'

test('ród w dopełniaczu: typowe końcówki; niepewne – null zamiast zgadywania', () => {
    const p = (o: Record<string, string | null>, m?: string) => { for (const [n, w] of Object.entries(o)) assert.equal(dopelniaczRodu(n, m), w, n) }
    p({ Kowalska: 'Kowalskich', Kowalski: 'Kowalskich', Nowacka: 'Nowackich', Zawadzka: 'Zawadzkich', Testowy: 'Testowych' })
    p({ Nowak: 'Nowaków', Testowiuk: 'Testowiuków', Kowalczyk: 'Kowalczyków', Wójcik: 'Wójcików', Mazur: 'Mazurów', Adamowicz: 'Adamowiczów', Lis: 'Lisów', Kuś: 'Kusiów', Stępień: null, Bedoń: 'Bedoniów' })
    p({ Dudek: 'Dudków', Krawiec: 'Krawców', Zaremba: 'Zarembów', Sikora: 'Sikorów', Kania: 'Kaniów', Moniuszko: 'Moniuszków', Matejko: 'Matejków' })
    p({ Mróz: null, Wróbel: null, Kozioł: null, Gołąb: null, Marzec: null, Linde: null, Biała: null, Malina: null, Wzorcowa: null, 'Nowak-Kowalska': null, 'Nowak (Nowacki)': null, '?': null, '': null, Kot: 'Kotów' })
    // nazwisko ojca rozstrzyga formę
    assert.deepEqual([dopelniaczRodu('Biała', 'Biały'), dopelniaczRodu('Malina', 'Malina'), dopelniaczRodu('Wzorcowa', 'Wzorcowy'), dopelniaczRodu('Kowalska', 'Nowak')], ['Białych', 'Malinów', 'Wzorcowych', 'Kowalskich'])
})
test('żona: „Anna z Kowalskich Nowak”; ostatni mąż, forma żeńska, ukryty mąż, niepewna odmiana, to samo nazwisko', () => {
    const s = stan([
        osoba('a', 'Anna', 'Kowalska', 'K'), osoba('b', 'Irena', 'Nowak', 'K'), osoba('c', 'Ewa', 'Mróz', 'K'), osoba('d', 'Maria', 'Nowak', 'K'), osoba('e', 'Zofia', '', 'K'), osoba('f', 'Helena', 'Kowalska', 'K'), osoba('g', 'Olga', 'Kowalska Nowak', 'K'), osoba('h', 'Iga', 'Lis', 'K'),
        osoba('m1', 'Jan', 'Nowak', 'M', { w: 'ja' }), osoba('m2', 'Piotr', 'Kowalski', 'M'), osoba('m3', 'Adam', '?', 'M'),
    ], [rodzina('r1', 'm1', 'a', [], '1900-01-01'), rodzina('r2', 'm2', 'b', [], '1930'), rodzina('r3', 'm1', 'b', [], '1910-01-01'), rodzina('r4', 'm2', 'c'), rodzina('r5', 'm1', 'd'), rodzina('r6', 'm1', 'e'), rodzina('r7', 'm1', 'g'), rodzina('r8', 'm3', 'h')])
    const n = (id: string) => nazwaZRodem(s, s.drzewo.osoby.get(id)!)
    assert.deepEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'm1'].map(n), ['Anna z Kowalskich Nowak', 'Irena z Nowaków Kowalska', 'Ewa Kowalska z d. Mróz', 'Maria Nowak', 'Zofia Nowak', 'Helena Kowalska', 'Olga Kowalska Nowak', 'Iga Lis', 'Jan Nowak'])
})
