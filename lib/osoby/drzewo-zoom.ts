// PK (decyzja 18.11): płynne przybliżanie całego drzewa (+ − ⤢, kółko myszy) – skala widoku, nie tylko wielkość liter.
// Czułość kółka i krok przycisków wspólne z planem (lib/przyblizenie.ts). Skala to --dr-skala (CSS zoom planszy); przewinięcie poprawiane tak, by punkt pod kursorem został na miejscu. Czyste funkcje.

import { czynnikKolka } from '../przyblizenie'

export const SKALA_MIN = 0.3
export const SKALA_MAX = 2
/** skala startowa całego drzewa (jak w makiecie zatwierdzonej 18.11) */
export const SKALA_START = 0.8
export { KROK_PRZYCISKU } from '../przyblizenie'

export const ogranicz = (s: number): number => Math.min(SKALA_MAX, Math.max(SKALA_MIN, Math.round(s * 1000) / 1000))

/** Nowe przewinięcie (w jednej osi), żeby punkt `kursor` (px od lewej / góry okna drzewa) został w tym samym miejscu treści. */
export const przewiniecie = (przew: number, kursor: number, s0: number, s1: number): number => Math.max(0, (przew + kursor) * (s1 / s0) - kursor)

/** Skala po obrocie kółka: deltaMode 1 = linie (Firefox), 2 = strony; gest szczypania na gładziku przychodzi z ctrlKey i małą deltą. */
export function skalaZKolka(s: number, deltaY: number, deltaMode = 0, szczypanie = false): number {
    return ogranicz(s * czynnikKolka(deltaY, deltaMode, szczypanie))
}

/** Skala przy szczypaniu: rośnie razem z odległością między palcami (d0 – na początku gestu). */
export const skalaSzczypania = (s0: number, d0: number, d: number): number => ogranicz(d0 > 0 ? (s0 * d) / d0 : s0)

/** Skala, przy której cała plansza mieści się w oknie drzewa (⤢). */
export function dopasowana(oknoSzer: number, oknoWys: number, planszaSzer: number, planszaWys: number): number {
    if (planszaSzer <= 0 || planszaWys <= 0) return SKALA_START
    return ogranicz(Math.min(oknoSzer / planszaSzer, oknoWys / planszaWys))
}
