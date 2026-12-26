// Tryb „ekran” (26.12): karta osoby otwarta z domowego tabletu z dopiskiem ?ekran=1 – przycisk „Wróć” i samoczynny powrót po 2 minutach
// bez dotyku, przez historię przeglądarki. Tryb trwa także po przejściu z karty dalej (odnośniki nie mają dopisku), więc początek wizyty
// jest zapamiętany w sessionStorage tej karty przeglądarki. Czyste reguły – widok: app/components/TrybEkranu.tsx.
export const PARAMETR_EKRANU = 'ekran'
export const KLUCZ_EKRANU = 'odp-ekran'
export const BEZCZYNNOSC_MS = 2 * 60_000

/** Początek wizyty: numer pozycji w historii strony (Navigation API) albo – w starszej przeglądarce – długość historii. */
export interface PoczatekWizyty { pozycja: number | null; dlugosc: number }
/** Bieżący stan historii: `pozycja` – navigation.currentEntry.index, `dlugosc` – history.length. */
export type StanHistorii = PoczatekWizyty

export const jestEkran = (zapytanie: string) => new URLSearchParams(zapytanie).get(PARAMETR_EKRANU) === '1'

/** Tryb ekranu na tej stronie – atrybut ustawia skrypt w app/layout.tsx przed malowaniem strony. */
export const trybEkranu = () => typeof document !== 'undefined' && document.documentElement.dataset.ekran === '1'
/** Pełny ekran przeglądarki pokazuje tylko wskazany element, więc „Wróć” by znikło. Na domowym tablecie wystarcza nakładka na całą stronę. */
export function pelnyEkran(el: HTMLElement | null | undefined) { if (!trybEkranu()) el?.requestFullscreen?.().catch(() => {}) }

export function odczytajPoczatek(t: string | null): PoczatekWizyty | null {
    try {
        const j = JSON.parse(t ?? 'null') as PoczatekWizyty | null
        return j && Number.isInteger(j.dlugosc) && (j.pozycja === null || Number.isInteger(j.pozycja)) ? { pozycja: j.pozycja, dlugosc: j.dlugosc } : null
    } catch { return null }
}

/** O ile stron cofnąć, żeby wrócić przed pierwszą stronę wizyty; 0 – nie ma dokąd wracać (karta otwarta w nowym oknie). */
export function ileWstecz(p: PoczatekWizyty, h: StanHistorii): number {
    const w = p.pozycja != null && h.pozycja != null ? h.pozycja - p.pozycja : h.dlugosc - p.dlugosc
    const n = Math.max(0, w) + 1
    return h.dlugosc > n ? n : 0
}

/** Adres z dopiskiem ekran=1 (krótki adres /k/… przekierowuje na kartę i nie może go zgubić). */
export const zEkranem = (adres: string) => `${adres}${adres.includes('?') ? '&' : '?'}${PARAMETR_EKRANU}=1`
