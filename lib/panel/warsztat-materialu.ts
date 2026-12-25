// Warsztat (25.12, decyzje 1–3): jeden ekran materiału. Odczyt i zapis całości – pól i opisu, stron skanów, tekstu stron i objaśnień.
// Zapis: najpierw sprawdzenie wszystkich wersji i pól (przy konflikcie nic się nie zmienia), potem plik opisu przez trasę Keystatic
// (te same uprawnienia, historia wersji, kosz i numery katalogowe), na końcu strony i objaśnienia.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { objasnieniaMaterialu, poprawObjasnienie, wersjaObjasnien, zapiszObjasnieniaWersja, type Objasnienie } from '../objasnienia'
import { ADRES_PLIKOW, KATALOG_PLIKOW } from '../pliki'
import { ID_MATERIALU, katalogStron, stronyMaterialu, ustawStrony, wersjaStron } from '../strony-materialow'
import { bledyPol, czytajPlikMaterialu, zlozPlikMaterialu } from './material-plik'
import { NOWY_PLIK, ZNACZNIK_SKANOW, type EdytowanyMaterial, type ObjasnienieEdycji, type WersjeMaterialu } from './material-model'
import { rowne } from './scal'
import { NAZWA_PLIKU_CZEKA } from './skany'

const KORZEN = () => process.cwd()
const relOpisu = (id: string) => `content/materialy/${id}.mdoc`
const sciezka = (rel: string) => path.join(/*turbopackIgnore: true*/ KORZEN(), ...rel.split('/'))
const skrot = (t: string) => crypto.createHash('sha1').update(t).digest('hex').slice(0, 16)
const plikOpisu = (id: string): string | null => { try { return fs.readFileSync(/*turbopackIgnore: true*/ sciezka(relOpisu(id)), 'utf8') } catch { return null } }

/** Objaśnienie do edycji: bez znaczników czasu (nadaje je serwer), żeby nie były „zmianą”. */
const doEdycji = ({ utworzono: _u, zmieniono: _z, ...o }: Objasnienie): ObjasnienieEdycji => o

export function wczytajWarsztat(id: string): { dane: EdytowanyMaterial; wersja: WersjeMaterialu; zapisano: string | null } | null {
    if (!ID_MATERIALU.test(id)) return null
    const t = plikOpisu(id)
    if (t === null) return null
    const { pola, tresc, plik } = czytajPlikMaterialu(t)
    const czasy = [relOpisu(id), `content/strony/${id}.json`, `content/objasnienia/${id}.json`].map((r) => { try { return fs.statSync(/*turbopackIgnore: true*/ sciezka(r)).mtimeMs } catch { return 0 } })
    return {
        dane: { pola, tresc, obrazy: {}, strony: stronyMaterialu(id).map((s) => ({ id: s.plik, ...(s.podpis ? { podpis: s.podpis } : {}) })), objasnienia: objasnieniaMaterialu(id).map(doEdycji), plik },
        wersja: { opis: skrot(t), strony: wersjaStron(id), objasnienia: wersjaObjasnien(id).wersja },
        zapisano: Math.max(...czasy) ? new Date(Math.max(...czasy)).toISOString() : null,
    }
}

const NAZWA_OBRAZU = /^[\p{L}\p{N}][\p{L}\p{N} ._()-]{0,120}\.(png|jpe?g|gif|webp|avif|svg)$/iu
export type WynikZapisu = { ok: true } | { ok: false; status: number; blad: string }
type ZapisKeystatic = (req: Request) => Promise<Response>
const odmowa = (status: number, blad: string): WynikZapisu => ({ ok: false, status, blad })
const KONFLIKT = 'Ten materiał zmienił się w międzyczasie.'

function dobryKsztalt(d: unknown): d is EdytowanyMaterial {
    const m = d as EdytowanyMaterial
    return !!m && typeof m === 'object' && !!m.pola && typeof m.pola === 'object' && typeof m.tresc === 'string' && Array.isArray(m.strony) && Array.isArray(m.objasnienia) && (m.plik === null || typeof m.plik === 'string') && (!m.obrazy || typeof m.obrazy === 'object')
}

/** Zapis opisu tą samą trasą, której używa formularz Keystatic. */
async function przezKeystatic(req: Request, zapis: ZapisKeystatic, additions: { path: string; contents: string }[]): Promise<WynikZapisu> {
    const h = new Headers()
    for (const k of ['cookie', 'authorization', 'origin', 'host', 'x-forwarded-host', 'x-forwarded-proto', 'sec-fetch-site']) { const v = req.headers.get(k); if (v) h.set(k, v) }
    h.set('content-type', 'application/json'); h.set('no-cors', '1')
    const r = await zapis(new Request(new URL('/api/keystatic/update', req.url), { method: 'POST', headers: h, body: JSON.stringify({ additions, deletions: [] }) }))
    if (r.ok) return { ok: true }
    const t = (await r.text().catch(() => '')).trim()
    let blad = t
    try { blad = (JSON.parse(t) as { blad?: string }).blad ?? t } catch { /* zwykły tekst */ }
    return odmowa(r.status >= 400 && r.status < 600 && r.status !== 409 ? r.status : 422, blad.slice(0, 600) || `Zapis odrzucony (${r.status}).`)
}

/**
 * Zapis całego materiału. `wersja` null – nowy materiał; `skanyZ` – katalog „szkic-…”, w którym czekają jego skany.
 */
export async function zapiszWarsztat(req: Request, id: string, d: unknown, wersja: WersjeMaterialu | null, zapis: ZapisKeystatic, skanyZ?: string): Promise<WynikZapisu> {
    if (!ID_MATERIALU.test(id) || id === 'nowy' || ZNACZNIK_SKANOW.test(id)) return odmowa(400, 'Zły adres strony – tylko małe litery bez polskich znaków, cyfry i łączniki.')
    if (!dobryKsztalt(d)) return odmowa(400, 'brak danych')
    if (skanyZ !== undefined && !ZNACZNIK_SKANOW.test(skanyZ)) return odmowa(400, 'zły znacznik skanów')
    const bledy = bledyPol(d.pola)
    if (bledy.length) return odmowa(422, bledy.join(' '))
    const obecny = plikOpisu(id)
    if (wersja === null) { if (obecny !== null) return odmowa(422, `Materiał o adresie /archiwum/${id} już jest. Zmień adres strony.`) }
    else {
        if (obecny === null) return odmowa(404, 'Nie ma takiego materiału.')
        if (skrot(obecny) !== wersja.opis || wersjaStron(id) !== wersja.strony || wersjaObjasnien(id).wersja !== wersja.objasnienia) return odmowa(409, KONFLIKT)
    }
    // plik nagrania, filmu albo PDF wgrany przed chwilą – na miejsce, zanim opis się do niego odwoła
    const zrodloSkanow = katalogStron(skanyZ ?? id)
    const dawnyPlik = obecny === null ? null : czytajPlikMaterialu(obecny).plik
    let plik: string | null | undefined, przeniesiony: { z: string; na: string } | null = null
    if (d.plik?.startsWith(NOWY_PLIK)) {
        const n = d.plik.slice(NOWY_PLIK.length)
        if (!NAZWA_PLIKU_CZEKA.test(n)) return odmowa(400, 'zła nazwa pliku')
        const z = path.join(/*turbopackIgnore: true*/ zrodloSkanow, n), na = sciezka(`${KATALOG_PLIKOW}/${id}/${n}`)
        if (!fs.existsSync(/*turbopackIgnore: true*/ z)) return odmowa(422, 'Wgranego pliku nie ma już na serwerze – wgraj go jeszcze raz.')
        await fs.promises.mkdir(path.dirname(na), { recursive: true })
        await fs.promises.rename(/*turbopackIgnore: true*/ z, na)
        przeniesiony = { z, na }; plik = `${ADRES_PLIKOW}${id}/${n}`
    } else if (d.plik !== dawnyPlik) return odmowa(422, 'Pliku materiału nie można usunąć – można go zastąpić innym.')
    const wycofajPlik = async () => { if (przeniesiony) await fs.promises.rename(przeniesiony.na, przeniesiony.z).catch(() => {}) }

    if (skanyZ) {
        const brak = d.strony.filter((s) => !/^s-[a-z0-9-]+\.(jpg|png|webp)$/.test(s.id) || !fs.existsSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ zrodloSkanow, s.id)))
        if (brak.length) { await wycofajPlik(); return odmowa(422, 'Części skanów nie ma już na serwerze – wgraj je jeszcze raz.') }
    }
    const obrazy: { path: string; contents: string }[] = []
    for (const [n, t] of Object.entries(d.obrazy ?? {})) {
        if (!NAZWA_OBRAZU.test(n) || typeof t !== 'string') { await wycofajPlik(); return odmowa(422, `Obraz w opisie ma niedozwoloną nazwę: „${n}”.`) }
        obrazy.push({ path: `public/images/materialy/${id}/${n}`, contents: t })
    }
    const nowy = zlozPlikMaterialu(obecny, d.pola, d.tresc, plik)
    // porównanie danych, nie tekstu: plik zapisany dawniej w innym układzie nie jest „zmianą”
    const zmianaOpisu = obecny === null || plik !== undefined || obrazy.length > 0 || (() => { const o = czytajPlikMaterialu(obecny); return o.tresc !== d.tresc || !rowne(o.pola, czytajPlikMaterialu(nowy).pola) })()
    if (zmianaOpisu) {
        const w = await przezKeystatic(req, zapis, [{ path: relOpisu(id), contents: Buffer.from(nowy, 'utf8').toString('base64') }, ...obrazy])
        if (!w.ok) { await wycofajPlik(); return w }
        if (plik !== undefined && dawnyPlik) await doKosza(id, dawnyPlik)
    }
    if (skanyZ && fs.existsSync(/*turbopackIgnore: true*/ zrodloSkanow)) {
        await fs.promises.mkdir(katalogStron(id), { recursive: true })
        for (const n of await fs.promises.readdir(/*turbopackIgnore: true*/ zrodloSkanow)) await fs.promises.rename(path.join(/*turbopackIgnore: true*/ zrodloSkanow, n), path.join(/*turbopackIgnore: true*/ katalogStron(id), n)).catch(() => {})
        await fs.promises.rmdir(/*turbopackIgnore: true*/ zrodloSkanow).catch(() => {})
    }
    const strony = d.strony.map((s) => ({ plik: s.id, ...(s.podpis ? { podpis: s.podpis } : {}) }))
    if (!rowne(strony, stronyMaterialu(id))) {
        const w = await ustawStrony(id, strony, wersja?.strony ?? '')
        if (!w.ok) return w.brak ? odmowa(422, 'Części skanów nie ma już na serwerze – wgraj je jeszcze raz. Opis został zapisany.') : odmowa(409, KONFLIKT)
    }
    return zapiszObjasnieniaWarsztatu(id, d.objasnienia, wersja?.objasnienia ?? '')
}

async function doKosza(id: string, adres: string) {
    const n = adres.startsWith(`${ADRES_PLIKOW}${id}/`) ? adres.slice(`${ADRES_PLIKOW}${id}/`.length) : ''
    if (!/^[\w-]+(\.[\w-]+)*$/.test(n)) return
    const kat = sciezka(`${KATALOG_PLIKOW}/${id}`), kosz = path.join(/*turbopackIgnore: true*/ kat, '_kosz')
    await fs.promises.mkdir(kosz, { recursive: true })
    await fs.promises.rename(path.join(/*turbopackIgnore: true*/ kat, n), path.join(/*turbopackIgnore: true*/ kosz, n)).catch(() => {})
}

async function zapiszObjasnieniaWarsztatu(id: string, zadane: ObjasnienieEdycji[], wersja: string): Promise<WynikZapisu> {
    const strony = new Set(stronyMaterialu(id).map((s) => s.plik))
    const dawne = new Map(objasnieniaMaterialu(id).map((o) => [o.id, o]))
    const teraz = new Date().toISOString().slice(0, 19) + 'Z'
    const widziane = new Set<string>(), nowe: Objasnienie[] = []
    for (const s of zadane.slice(0, 2000)) {
        const o = poprawObjasnienie(s)
        if (!o || !strony.has(o.strona) || widziane.has(o.id)) continue
        widziane.add(o.id)
        const by = dawne.get(o.id), zmiana = !by || !rowne(doEdycji(by), doEdycji(o))
        nowe.push({ ...doEdycji(o), utworzono: by?.utworzono ?? teraz, ...(zmiana ? { zmieniono: teraz } : by?.zmieniono ? { zmieniono: by.zmieniono } : {}) })
    }
    if (rowne(nowe, [...dawne.values()])) return { ok: true }
    return (await zapiszObjasnieniaWersja(id, nowe, wersja)).ok ? { ok: true } : odmowa(409, KONFLIKT)
}
