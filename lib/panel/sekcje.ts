// Łatka spójności (25.12): sekcje długich formularzy Keystatic. Sekcja to sam nagłówek w formularzu – pole bez danych (nic nie
// zapisuje i nic nie czyta), więc format plików w content/ zostaje bez zmian. Kolejność pól = kolejność w sekcjach.
import { createElement } from 'react'
import type { BasicFormField } from '@keystatic/core'
import { NaglowekSekcji } from '../../app/keystatic/SekcjaFormularza'

export const PRZEDROSTEK_SEKCJI = '_sekcja'
export const kluczSekcji = (i: number) => `${PRZEDROSTEK_SEKCJI}${i + 1}`

export function sekcja(nazwa: string): BasicFormField<null> {
    return {
        kind: 'form', label: '', Input: () => createElement(NaglowekSekcji, { nazwa }), defaultValue: () => null,
        parse: () => null, validate: () => null, serialize: () => ({ value: undefined }), reader: { parse: () => null },
    }
}

/**
 * Schemat z nagłówkami sekcji. Każde pole musi być w dokładnie jednej sekcji – pominięte albo wpisane dwa razy to błąd przy
 * starcie (inaczej pole zniknęłoby z formularza, a zapis usunąłby jego wartość z pliku). Typ zostaje typem schematu wejściowego.
 */
export function zSekcjami<S extends Record<string, unknown>>(uklad: Record<string, (keyof S & string)[]>, schemat: S): S {
    const w: Record<string, unknown> = {}
    Object.entries(uklad).forEach(([nazwa, pola], i) => {
        w[kluczSekcji(i)] = sekcja(nazwa)
        for (const p of pola) {
            if (!(p in schemat)) throw new Error(`Sekcja „${nazwa}”: nie ma pola ${p}`)
            if (p in w) throw new Error(`Pole ${p} jest w dwóch sekcjach`)
            w[p] = schemat[p]
        }
    })
    const brak = Object.keys(schemat).filter((p) => !(p in w))
    if (brak.length) throw new Error(`Pola bez sekcji: ${brak.join(', ')}`)
    return w as S
}
