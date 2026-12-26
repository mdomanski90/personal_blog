// Tryb „ekran” (26.12): karta osoby otwarta z domowego tabletu z dopiskiem ?ekran=1 – przycisk „Wróć” i samoczynny powrót po 2 minutach
// bez dotyku, przez historię przeglądarki. Tryb trwa także po przejściu z karty dalej (odnośniki nie mają dopisku), więc początek wizyty
// jest zapamiętany w sessionStorage tej karty przeglądarki. Czyste reguły – widok: app/components/TrybEkranu.tsx.
export const PARAMETR_EKRANU = 'ekran'
export const KLUCZ_EKRANU = 'odp-ekran'
export const BEZCZYNNOSC_MS = 2 * 60_000

/** Po tylu minutach bez zmiany strony zapamiętany początek wizyty uznajemy za stary. */
export const WAZNOSC_POCZATKU_MS = 10 * 60_000
/** Czas na opuszczenie strony po dotknięciu „Wróć”; potem przycisk wraca do zwykłego stanu. */
export const CZEKANIE_NA_POWROT_MS = 3000
/** Palec może się tyle przesunąć, a dotknięcie „Wróć” nadal się liczy. */
export const LUZ_DOTYKU_PX = 30

/** Początek wizyty: miejsce pierwszej strony w historii karty przeglądarki i czas ostatniej strony wizyty. */
export interface PoczatekWizyty { miejsce: number; kiedy: number }
/** Bieżący stan historii: `pozycja` – navigation.currentEntry.index (tylko strony naszego adresu; null, gdy przeglądarka nie zna
    `navigation`), `naprzod` – ile naszych stron leży za bieżącą, `dlugosc` – history.length (liczy także inne adresy, np. logowanie). */
export interface StanHistorii { pozycja: number | null; naprzod: number; dlugosc: number }
const miejsce = (h: StanHistorii) => h.dlugosc - 1 - h.naprzod
export const jestEkran = (zapytanie: string) => new URLSearchParams(zapytanie).get(PARAMETR_EKRANU) === '1'

/** Tryb ekranu na tej stronie – atrybut ustawia skrypt w app/layout.tsx przed malowaniem strony. */
export const trybEkranu = () => typeof document !== 'undefined' && document.documentElement.dataset.ekran === '1'
/** Pełny ekran przeglądarki pokazuje tylko wskazany element, więc „Wróć” by znikło. Na domowym tablecie wystarcza nakładka na całą stronę. */
export function pelnyEkran(el: HTMLElement | null | undefined) { if (!trybEkranu()) el?.requestFullscreen?.().catch(() => {}) }

export function odczytajPoczatek(t: string | null): PoczatekWizyty | null {
    try {
        const j = JSON.parse(t ?? 'null') as PoczatekWizyty | null
        return j && Number.isInteger(j.miejsce) && Number.isFinite(j.kiedy) ? { miejsce: j.miejsce, kiedy: j.kiedy } : null
    } catch { return null }
}

/** Strona z dopiskiem: zaczyna wizytę albo (np. po powrocie z logowania) należy do trwającej. */
export function poczatekWizyty(p: PoczatekWizyty | null, h: StanHistorii, teraz: number): PoczatekWizyty {
    const trwa = p && teraz - p.kiedy < WAZNOSC_POCZATKU_MS && miejsce(h) > p.miejsce
    return { miejsce: trwa ? p.miejsce : miejsce(h), kiedy: teraz }
}

/** O ile stron cofnąć, żeby wrócić przed wizytę; 0 – nie ma dokąd wracać (karta otwarta w nowym oknie).
    `pozycja + 1` to skok przed wszystkie nasze strony; licznik historii łapie też przejście przez inny adres (logowanie),
    którego `navigation` nie widzi. Bierzemy dalszy z dwóch. Bez `navigation` – zwykłe jedno cofnięcie. */
export function ileWstecz(p: PoczatekWizyty, h: StanHistorii): number {
    if (h.pozycja == null) return h.dlugosc > 1 ? 1 : 0
    const n = Math.max(h.pozycja + 1, miejsce(h) - p.miejsce + 1)
    return h.dlugosc > n ? n : 0
}

/** Adres z dopiskiem ekran=1 (krótki adres /k/… przekierowuje na kartę i nie może go zgubić). */
export const zEkranem = (adres: string) => `${adres}${adres.includes('?') ? '&' : '?'}${PARAMETR_EKRANU}=1`
