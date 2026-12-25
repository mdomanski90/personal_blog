// Warsztat (25.12): jeden ekran materiału – wspólny model dla przeglądarki i serwera (bez fs). Format plików w content/ bez zmian:
// pola i opis = content/materialy/<id>.mdoc, strony = content/strony/<id>.json, tekst stron i objaśnienia = content/objasnienia/<id>.json.
import { calaStrona, type Ksztalt, type RodzajObjasnienia, type WidocznoscObjasnienia } from '../objasnienia-widok'

export interface PunktMapy { name: string; description: string; type: string; coordinates: string; approximate: boolean }
export interface PolaMaterialu {
    title: string; type: string; temporal: string; visibility: string; language: string
    transcription: string
    spatial: string[]; subject: string[]; relation: string[]; collections: string[]; institutions: string[]; peopleIds: string[]
    mapPoints: PunktMapy[]
    creator: string; provenance: string; contributor: string; repository: string; identifier: string; rights: string; source: string; credit: string
    sources: string[]
    dateSubmitted: string | null; onHomepage: boolean; focus: string; reportedBy: string; contributeHide: boolean; note: string
}
export interface StronaEdycji { id: string; podpis?: string }
export interface ObjasnienieEdycji {
    id: string; strona: string; x: number; y: number; w: number; h: number; rodzaj: RodzajObjasnienia; tekst: string; jezyki?: string[]
    powiazania: string[]; opracowal: string; weryfikacja?: string; widocznosc: WidocznoscObjasnienia; ksztalt?: Ksztalt
}
export interface EdytowanyMaterial {
    pola: PolaMaterialu
    /** treść opisu (Markdoc) */
    tresc: string
    /** nowe obrazy wklejone w opis: nazwa pliku → base64 */
    obrazy: Record<string, string>
    strony: StronaEdycji[]
    objasnienia: ObjasnienieEdycji[]
    /** adres pliku (/pliki/<id>/<plik>) albo „nowy:<plik>” – wgrany, czeka na zapis */
    plik: string | null
}
export interface WersjeMaterialu { opis: string; strony: string; objasnienia: string }

export const POLA_TEKSTOWE = ['title', 'temporal', 'language', 'transcription', 'creator', 'provenance', 'contributor', 'repository', 'identifier', 'rights', 'source', 'credit', 'reportedBy', 'note'] as const
export const ETYKIETY_POL: Record<keyof PolaMaterialu, string> = {
    title: 'tytuł', type: 'rodzaj', temporal: 'data powstania', visibility: 'kto może zobaczyć', language: 'język', transcription: 'dawna transkrypcja całości',
    spatial: 'miejsca', subject: 'leksykon', relation: 'obiekty', collections: 'zbiory', institutions: 'parafie i urzędy', peopleIds: 'osoby', mapPoints: 'punkty na mapie',
    creator: 'autor, wytwórca', provenance: 'przekazał(a)', contributor: 'opracował(a)', repository: 'archiwum albo właściciel', identifier: 'sygnatura', rights: 'prawa', source: 'pochodzenie', credit: 'podpis pod skanem', sources: 'źródła opisu',
    dateSubmitted: 'dodano', onHomepage: 'zapowiedź na stronie głównej', focus: 'kadr miniatury', reportedBy: 'zgłosił(a)', contributeHide: 'nie pokazuj w „współtwórz”', note: 'notatka robocza',
}
export const PUSTE_POLA: PolaMaterialu = {
    title: '', type: 'dokument', temporal: '', visibility: 'publiczne', language: '', transcription: '', spatial: [], subject: [], relation: [], collections: [], institutions: [], peopleIds: [], mapPoints: [],
    creator: '', provenance: '', contributor: '', repository: '', identifier: '', rights: '', source: '', credit: '', sources: [], dateSubmitted: null, onHomepage: true, focus: 'srodek', reportedBy: '', contributeHide: false, note: '',
}

/** Znacznik katalogu, w którym czekają skany materiału jeszcze niezapisanego. */
export const ZNACZNIK_SKANOW = /^szkic-[a-z0-9]{8,16}$/
export const nowyZnacznik = () => `szkic-${(Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(0, 14)}`
export const NOWY_PLIK = 'nowy:'
/** Pliki, które nie są stroną skanu: nagranie, film, PDF. */
export const ROZSZERZENIA_PLIKU = /\.(mp3|m4a|ogg|opus|wav|flac|mp4|webm|mov|pdf)$/i

// ---------- tekst strony: odczyt i tłumaczenie na całej stronie skanu ----------
export { calaStrona }
export const CALA_STRONA = { x: 0, y: 0, w: 100, h: 100 }
export const tekstStrony = (l: ObjasnienieEdycji[], strona: string, rodzaj: 'odczyt' | 'tlumaczenie') => l.find((o) => o.strona === strona && o.rodzaj === rodzaj && calaStrona(o))

/** Lista objaśnień po zmianie tekstu strony; pusty tekst usuwa wpis. */
export function zmienTekstStrony(l: ObjasnienieEdycji[], strona: string, rodzaj: 'odczyt' | 'tlumaczenie', zm: { tekst?: string; jezyki?: string[] }, nowe: { id: string; opracowal: string; widocznosc?: WidocznoscObjasnienia }): ObjasnienieEdycji[] {
    const jest = tekstStrony(l, strona, rodzaj)
    if (!jest) {
        if (!zm.tekst) return l
        return [...l, { id: nowe.id, strona, ...CALA_STRONA, rodzaj, tekst: zm.tekst, ...(zm.jezyki?.length ? { jezyki: zm.jezyki } : {}), powiazania: [], opracowal: nowe.opracowal, widocznosc: nowe.widocznosc ?? 'publiczne' }]
    }
    if (zm.tekst === '') return l.filter((o) => o !== jest)
    const n = { ...jest, ...zm }
    if (!n.jezyki?.length) delete n.jezyki
    return l.map((o) => (o === jest ? n : o))
}

/** Wstawka w miejscu zaznaczenia: „[…]” albo zaznaczony tekst z „[?]”. */
export function wstawZnacznik(tekst: string, od: number, dokad: number, znacznik: 'nieczytelne' | 'niepewne'): { tekst: string; kursor: number } {
    const wybrane = tekst.slice(od, dokad)
    const w = znacznik === 'niepewne' ? `${wybrane} [?]`.replace(/^ /, '') : '[…]'
    return { tekst: tekst.slice(0, od) + w + tekst.slice(dokad), kursor: od + w.length }
}

export const podpisZrodla = (p: Pick<PolaMaterialu, 'credit' | 'repository' | 'identifier' | 'rights'>) => p.credit.trim() || [p.repository, p.identifier, p.rights].map((x) => x.trim()).filter(Boolean).join(' · ')
/** Czego brakuje w zakładce „źródło i prawa” (te same braki, co w „do opracowania”). */
export const brakiPraw = (p: PolaMaterialu): ('pochodzenie' | 'prawa')[] => [...(!p.source.trim() && !p.provenance.trim() && !p.repository.trim() ? ['pochodzenie' as const] : []), ...(!p.rights.trim() ? ['prawa' as const] : [])]
