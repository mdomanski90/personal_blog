// Warsztat (25.12): odczyt i zapis pliku materiału (content/materialy/<id>.mdoc) dokładnie tak, jak robi to formularz Keystatic –
// każde pole przechodzi przez pole z keystatic.config.ts (parse, validate, serialize), nagłówek przez js-yaml `dump`.
// Pola nieznane (dopisane ręcznie) i pole pliku zostają bez zmian. Zapis na dysk robi trasa Keystatic (te same strażniki i historia).
import * as yaml from 'js-yaml'
import config from '../../keystatic.config'
import { RODZAJE_MATERIALOW } from '../materialy'
import { rozdziel, serializuj } from './listy'
import { ETYKIETY_POL, PUSTE_POLA, type PolaMaterialu } from './material-model'

type Pole = { kind: string; formKind?: string; label?: string; defaultValue?: () => unknown; parse?: (v: unknown, a?: unknown) => unknown; validate?: (v: unknown, a?: unknown) => unknown; serialize?: (v: unknown, a?: unknown) => { value: unknown }; element?: Pole; fields?: Record<string, Pole> }
const SCHEMAT = (config as unknown as { collections: { materialy: { schema: Record<string, Pole> } } }).collections.materialy.schema
const WYBOR: Partial<Record<keyof PolaMaterialu, string[]>> = { type: Object.keys(RODZAJE_MATERIALOW), visibility: ['publiczne', 'bliscy', 'ja'], focus: ['srodek', 'gora', 'dol', 'lewa', 'prawa'] }
const POLA = Object.keys(ETYKIETY_POL) as (keyof PolaMaterialu)[]

function czytaj(f: Pole, v: unknown): unknown {
    if (f.kind === 'array') return (Array.isArray(v) ? v : []).map((x) => czytaj(f.element!, x))
    if (f.kind === 'object') return Object.fromEntries(Object.entries(f.fields!).map(([k, x]) => [k, czytaj(x, (v as Record<string, unknown> | null)?.[k])]))
    return f.parse!(v, {})
}
function zapisz(f: Pole, v: unknown): unknown {
    if (f.kind === 'array') return (v as unknown[]).map((x) => zapisz(f.element!, x))
    if (f.kind === 'object') return Object.fromEntries(Object.entries(f.fields!).map(([k, x]) => [k, zapisz(x, (v as Record<string, unknown>)[k])]).filter(([, x]) => x !== undefined))
    return f.serialize!(v, {}).value
}
function sprawdzPole(f: Pole, v: unknown): void {
    if (f.kind === 'array') { if (!Array.isArray(v)) throw new Error('oczekiwana lista'); v.forEach((x) => sprawdzPole(f.element!, x)); return }
    if (f.kind === 'object') { for (const [k, x] of Object.entries(f.fields!)) sprawdzPole(x, (v as Record<string, unknown> | null)?.[k]); return }
    f.validate!(v, {})
}

const naglowekPliku = (t: string) => { const r = rozdziel(t); if (!r) throw new Error('Plik materiału nie ma nagłówka – popraw go w pełnym formularzu.'); return { surowe: (yaml.load(r.naglowek) ?? {}) as Record<string, unknown>, tresc: r.cialo } }

export function czytajPlikMaterialu(tekst: string): { pola: PolaMaterialu; tresc: string; plik: string | null } {
    const { surowe, tresc } = naglowekPliku(tekst)
    const pola = { ...PUSTE_POLA } as Record<string, unknown>
    for (const k of POLA) {
        if (k === 'title') { pola.title = typeof surowe.title === 'string' ? surowe.title : ''; continue }
        pola[k] = czytaj(SCHEMAT[k], surowe[k]) ?? PUSTE_POLA[k]
    }
    return { pola: pola as unknown as PolaMaterialu, tresc, plik: typeof surowe.file === 'string' ? surowe.file : null }
}

/** Błędy pól (nazwa pola i komunikat z konfiguracji) – zanim cokolwiek zostanie zapisane. */
export function bledyPol(p: PolaMaterialu): string[] {
    const L: string[] = []
    if (typeof p.title !== 'string' || !p.title.trim()) L.push('Wpisz tytuł.')
    for (const k of POLA) {
        if (k === 'title') continue
        try {
            sprawdzPole(SCHEMAT[k], p[k])
            if (WYBOR[k] && !WYBOR[k]!.includes(String(p[k]))) throw new Error('')
        } catch (e) {
            const t = e instanceof Error ? e.message : String(e)
            // komunikaty z naszej konfiguracji są po polsku; własne komunikaty Keystatic (po angielsku) – zastąpione
            L.push(`Pole „${ETYKIETY_POL[k]}”: ${k === 'mapPoints' ? 'każdy punkt musi mieć nazwę i współrzędne, np. 51.5236, 32.4955.' : /^(Niepoprawny|Bez adresu)/.test(t) ? t : 'nieprawidłowa wartość.'}`)
        }
    }
    return L
}

/** Nowa treść pliku: kolejność pól jak w Keystatic, pole pliku i pola nieznane bez zmian (chyba że podano nowy plik). */
export function zlozPlikMaterialu(tekst: string | null, p: PolaMaterialu, tresc: string, plik?: string | null): string {
    const surowe = tekst === null ? {} : naglowekPliku(tekst).surowe
    const wynik: Record<string, unknown> = {}
    // puste wiersze listy źródeł nie trafiają do pliku
    p = { ...p, sources: p.sources.map((x) => x.trim()).filter(Boolean) }
    for (const k of Object.keys(SCHEMAT)) {
        if (k === 'title') wynik.title = p.title.trim()
        else if (k === 'file') wynik.file = plik === undefined ? surowe.file : plik ?? undefined
        else if ((POLA as string[]).includes(k)) wynik[k] = zapisz(SCHEMAT[k], p[k as keyof PolaMaterialu])
    }
    for (const [k, v] of Object.entries(surowe)) if (!(k in SCHEMAT)) wynik[k] = v
    return serializuj(Object.fromEntries(Object.entries(wynik).filter(([, v]) => v !== undefined)), tresc)
}
