// Warsztat (decyzja 25.12, wariant B): szkice niezapisanych zmian – jeden plik na pozycję i konto w content/_panel/szkice
// (katalog _panel należy do usługi, jak praca.json; nie jest treścią strony). Czytelnik nigdy ich nie widzi.
import fs from 'node:fs/promises'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { ktoTeraz } from '../konta/straz'

export const RODZAJE_SZKICOW = ['osoba', 'material', 'nowy-material', 'plan'] as const
export type RodzajSzkicu = (typeof RODZAJE_SZKICOW)[number]
export interface SzkicPliku { czas: string; dane: unknown; baza: unknown; wersja: unknown }
export const MAKS_SZKICU = 20_000_000

const ID = /^[a-z0-9][a-z0-9-]{0,120}$/
export const dobrySzkic = (rodzaj: unknown, id: unknown): rodzaj is RodzajSzkicu => RODZAJE_SZKICOW.includes(rodzaj as RodzajSzkicu) && typeof id === 'string' && ID.test(id)
const kat = (korzen: string) => path.join(/*turbopackIgnore: true*/ korzen, 'content', '_panel', 'szkice')
/** Konto w nazwie pliku – szkic jednej osoby nie nadpisuje szkicu drugiej. Bez kont – „wspolny”. */
const konto = () => (ktoTeraz()?.id ?? 'wspolny').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) || 'wspolny'
const plik = (korzen: string, rodzaj: RodzajSzkicu, id: string) => path.join(/*turbopackIgnore: true*/ kat(korzen), `${rodzaj}.${id}.${konto()}.json`)

export async function wczytajSzkicPozycji(rodzaj: RodzajSzkicu, id: string, korzen = process.cwd()): Promise<SzkicPliku | null> {
    if (!dobrySzkic(rodzaj, id)) return null
    try {
        const s = JSON.parse(await fs.readFile(/*turbopackIgnore: true*/ plik(korzen, rodzaj, id), 'utf8')) as SzkicPliku
        return s && typeof s.czas === 'string' && s.dane && s.baza ? s : null
    } catch { return null }
}

export async function zapiszSzkicPozycji(rodzaj: RodzajSzkicu, id: string, s: Omit<SzkicPliku, 'czas'>, korzen = process.cwd()): Promise<string> {
    if (!dobrySzkic(rodzaj, id)) throw new Error('zły identyfikator szkicu')
    const czas = new Date().toISOString(), p = plik(korzen, rodzaj, id), tmp = `${p}.${randomBytes(4).toString('hex')}.tmp`
    await fs.mkdir(kat(korzen), { recursive: true })
    await fs.writeFile(/*turbopackIgnore: true*/ tmp, JSON.stringify({ czas, dane: s.dane, baza: s.baza, wersja: s.wersja }), { mode: 0o640 })
    await fs.rename(/*turbopackIgnore: true*/ tmp, p)
    return czas
}

export async function usunSzkicPozycji(rodzaj: RodzajSzkicu, id: string, korzen = process.cwd()): Promise<void> {
    if (dobrySzkic(rodzaj, id)) await fs.rm(/*turbopackIgnore: true*/ plik(korzen, rodzaj, id), { force: true })
}

/** Szkice bieżącego konta (najnowsze pierwsze) – do przypomnienia na pulpicie. */
export async function mojeSzkice(korzen = process.cwd()): Promise<{ rodzaj: RodzajSzkicu; id: string; czas: string }[]> {
    const k = `.${konto()}.json`
    const pliki = await fs.readdir(/*turbopackIgnore: true*/ kat(korzen)).catch(() => [] as string[])
    const wyn: { rodzaj: RodzajSzkicu; id: string; czas: string }[] = []
    for (const p of pliki) {
        if (!p.endsWith(k)) continue
        const [rodzaj, id] = p.slice(0, -k.length).split('.')
        if (!dobrySzkic(rodzaj, id)) continue
        const s = await fs.stat(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ kat(korzen), p)).catch(() => null)
        if (s) wyn.push({ rodzaj, id, czas: s.mtime.toISOString() })
    }
    return wyn.sort((a, b) => b.czas.localeCompare(a.czas))
}
