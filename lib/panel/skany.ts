// Warsztat (25.12): przyjęcie pliku do katalogu materiału (albo do katalogu „szkic-…” materiału jeszcze niezapisanego).
// Plik czeka tam na „zapisz”; czytelnik nie dostanie go, dopóki nie ma go na liście stron albo w polu pliku.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import sharp from 'sharp'
import { katalogStron } from '../strony-materialow'
import { ROZSZERZENIA_PLIKU } from './material-model'

export const MAKS_SKANU = 60 * 1024 * 1024
export const MAKS_PLIKU = 500 * 1024 * 1024
export const NAZWA_PLIKU_CZEKA = /^plik-[a-z0-9]+-[a-f0-9]{6}\.[a-z0-9]{2,4}$/

type Przyjety = { rodzaj: 'strona' | 'plik'; nazwa: string } | { blad: string; status: number }
const nazwa = (p: string, roz: string) => `${p}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}.${roz}`

export async function przyjmijPlik(katalog: string, f: File, zNagraniem: boolean): Promise<Przyjety> {
    const kat = katalogStron(katalog)
    const zapisz = async (n: string, dane: Buffer) => {
        await fs.promises.mkdir(kat, { recursive: true })
        await fs.promises.writeFile(path.join(/*turbopackIgnore: true*/ kat, n), dane)
    }
    if (zNagraniem && ROZSZERZENIA_PLIKU.test(f.name)) {
        if (f.size > MAKS_PLIKU) return { blad: 'Plik większy niż 500 MB.', status: 413 }
        const n = nazwa('plik', f.name.split('.').pop()!.toLowerCase())
        await zapisz(n, Buffer.from(await f.arrayBuffer()))
        return { rodzaj: 'plik', nazwa: n }
    }
    if (f.size > MAKS_SKANU) return { blad: 'Plik większy niż 60 MB.', status: 413 }
    const wejscie = Buffer.from(await f.arrayBuffer())
    let meta: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>
    try { meta = await sharp(wejscie).metadata() } catch { return { blad: `„${f.name}” to nie jest obraz (JPG, PNG, WebP, TIFF)${zNagraniem ? ', PDF, nagranie ani film' : ''}.`, status: 400 } }
    // JPG/PNG/WebP zostają jak są; TIFF i inne – na JPG (przeglądarki nie pokazują TIFF)
    const roz = meta.format === 'jpeg' ? 'jpg' : meta.format === 'png' ? 'png' : meta.format === 'webp' ? 'webp' : 'jpg'
    const dane = roz === 'jpg' && meta.format !== 'jpeg' ? await sharp(wejscie).rotate().jpeg({ quality: 92 }).toBuffer() : wejscie
    const n = nazwa('s', roz)
    await zapisz(n, dane)
    return { rodzaj: 'strona', nazwa: n }
}

/** Zmniejszony podgląd obrazu z katalogu (WebP) albo null. */
export async function podgladSkanu(katalog: string, plik: string, duzy: boolean): Promise<Blob | null> {
    try {
        return new Blob([new Uint8Array(await sharp(path.join(/*turbopackIgnore: true*/ katalogStron(katalog), plik)).rotate().resize({ width: duzy ? 2400 : 480, withoutEnlargement: true }).webp({ quality: duzy ? 85 : 78 }).toBuffer())], { type: 'image/webp' })
    } catch { return null }
}
