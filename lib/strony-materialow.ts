// Strony materiałów archiwum (skany wielostronicowych dokumentów).
// Pliki: pliki-archiwum/strony/<materiał>/<plik> (poza public/, wydawane przez /pliki/strony/… po sprawdzeniu widoczności).
// Kolejność i podpisy: content/strony/<materiał>.json – zapisuje je panel (/keystatic/panel/materialy/<id>),
// Keystatic tych plików nie dotyka.

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { ADRES_PLIKOW, KATALOG_PLIKOW } from './pliki'

export interface StronaMaterialu { plik: string; podpis?: string }

export const ID_MATERIALU = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const NAZWA_STRONY = /^s-[a-z0-9-]+\.(jpg|png|webp)$/

const KAT_PLIKOW = () => path.join(/*turbopackIgnore: true*/ process.cwd(), KATALOG_PLIKOW, 'strony')
const KAT_LIST = () => path.join(/*turbopackIgnore: true*/ process.cwd(), 'content', 'strony')

export const katalogStron = (id: string) => path.join(/*turbopackIgnore: true*/ KAT_PLIKOW(), id)
const plikListy = (id: string) => path.join(/*turbopackIgnore: true*/ KAT_LIST(), `${id}.json`)

/** Adres strony na stronie www (przez /pliki/strony/…). */
export const adresStrony = (id: string, plik: string) => `${ADRES_PLIKOW}strony/${id}/${plik}`

export function stronyMaterialu(id: string): StronaMaterialu[] {
    if (!ID_MATERIALU.test(id)) return []
    try {
        const d = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ plikListy(id), 'utf8')) as { strony?: StronaMaterialu[] }
        return (d.strony ?? []).filter((s) => s && NAZWA_STRONY.test(s.plik)).map((s) => ({ plik: s.plik, ...(s.podpis?.trim() ? { podpis: s.podpis.trim().slice(0, 200) } : {}) }))
    } catch {
        return []
    }
}

export async function zapiszStrony(id: string, strony: StronaMaterialu[]): Promise<void> {
    await fs.promises.mkdir(KAT_LIST(), { recursive: true })
    const tmp = `${plikListy(id)}.${process.pid}.tmp`
    await fs.promises.writeFile(tmp, JSON.stringify({ strony }, null, 2) + '\n')
    await fs.promises.rename(tmp, plikListy(id))
}

/** Wersja listy stron (skrót pliku); brak pliku – pusta. */
export function wersjaStron(id: string): string {
    if (!ID_MATERIALU.test(id)) return ''
    try { return crypto.createHash('sha1').update(fs.readFileSync(/*turbopackIgnore: true*/ plikListy(id))).digest('hex').slice(0, 16) } catch { return '' }
}

const kolejkaStron = new Map<string, Promise<unknown>>()
/** Zmiany listy stron jednego materiału idą po kolei – dodanie skanu i zapis podpisu nie nadpisują się nawzajem. */
function poKolei<T>(id: string, zadanie: () => Promise<T>): Promise<T> {
    const z = (kolejkaStron.get(id) ?? Promise.resolve()).then(zadanie)
    kolejkaStron.set(id, z.catch(() => undefined))
    return z
}

/** Nowa strona na końcu bieżącej listy (nie wymaga wersji – niczego nie usuwa). */
export const dopiszStrone = (id: string, strona: StronaMaterialu) => poKolei(id, () => zapiszStrony(id, [...stronyMaterialu(id), strona]))

/**
 * Łatka 25.12 (audyt nr 3, A3-04 / PNL-16; zasada 2.3): kolejność, podpisy i usunięcie stron tylko na liście, którą panel
 * wczytał (wersja). Starsza lista – `ok: false` i nic się nie zmienia; wcześniej strony spoza niej szły do kosza.
 * Pliki stron usuniętych z listy przenosimy do `_kosz` dopiero po zapisaniu nowej listy.
 */
/**
 * Warsztat (25.12): cała lista stron z ekranu materiału – także strony wgrane przed chwilą (pliki czekają w katalogu materiału,
 * na listę trafiają dopiero tu). Strona usunięta i przywrócona „cofnij” wraca z kosza. Starsza lista – `ok: false` i nic się nie zmienia.
 */
export function ustawStrony(id: string, zadane: StronaMaterialu[], wersja: string): Promise<{ ok: boolean; brak?: string[] }> {
    return poKolei(id, async () => {
        if (wersjaStron(id) !== wersja) return { ok: false }
        const kat = katalogStron(id), kosz = path.join(/*turbopackIgnore: true*/ kat, '_kosz')
        const jest = (p: string) => fs.existsSync(/*turbopackIgnore: true*/ p)
        const byly = new Set<string>(), nowe: StronaMaterialu[] = [], brak: string[] = []
        for (const s of zadane) {
            if (!s || !NAZWA_STRONY.test(s.plik) || byly.has(s.plik)) continue
            byly.add(s.plik)
            const plik = path.join(/*turbopackIgnore: true*/ kat, s.plik), wKoszu = path.join(/*turbopackIgnore: true*/ kosz, s.plik)
            if (!jest(plik) && !jest(wKoszu)) { brak.push(s.plik); continue }
            nowe.push({ plik: s.plik, ...(s.podpis?.trim() ? { podpis: String(s.podpis).trim().slice(0, 200) } : {}) })
        }
        if (brak.length) return { ok: false, brak }
        for (const s of nowe) if (!jest(path.join(/*turbopackIgnore: true*/ kat, s.plik))) await fs.promises.rename(path.join(/*turbopackIgnore: true*/ kosz, s.plik), path.join(/*turbopackIgnore: true*/ kat, s.plik))
        const usuniete = stronyMaterialu(id).map((s) => s.plik).filter((p) => !byly.has(p))
        await zapiszStrony(id, nowe)
        if (usuniete.length) await fs.promises.mkdir(kosz, { recursive: true })
        for (const p of usuniete) await fs.promises.rename(path.join(/*turbopackIgnore: true*/ kat, p), path.join(/*turbopackIgnore: true*/ kosz, p)).catch(() => {})
        return { ok: true }
    })
}

export function zmienStrony(id: string, zadane: StronaMaterialu[], wersja: string): Promise<{ ok: boolean }> {
    return poKolei(id, async () => {
        if (wersjaStron(id) !== wersja) return { ok: false }
        const obecne = new Set(stronyMaterialu(id).map((s) => s.plik))
        const nowe = zadane.filter((s) => s && NAZWA_STRONY.test(s.plik) && obecne.delete(s.plik)).map((s) => ({ plik: s.plik, ...(s.podpis?.trim() ? { podpis: String(s.podpis).trim().slice(0, 200) } : {}) }))
        await zapiszStrony(id, nowe)
        // w `obecne` zostały strony, których nie ma na nowej liście
        for (const p of obecne) {
            const kosz = path.join(/*turbopackIgnore: true*/ katalogStron(id), '_kosz')
            await fs.promises.mkdir(kosz, { recursive: true })
            await fs.promises.rename(path.join(/*turbopackIgnore: true*/ katalogStron(id), p), path.join(/*turbopackIgnore: true*/ kosz, p)).catch(() => {})
        }
        return { ok: true }
    })
}
