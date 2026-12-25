// Życzenie właściciela 25.12: „gdy wyszukuję osobę, nie wiem, z kim może być połączona”. Krótki opis najbliższej rodziny
// (wyniki szukania, podpowiedzi, karta osoby na drzewie) i liczba pokoleń, które da się jeszcze rozwinąć.
// Tylko osoby widoczne dla czytelnika (zasada 1.5) – o krewnym ukrytym nie ma tu ani słowa, ani liczby.
import { nazwaOsoby } from './model'
import type { StanOsob } from './dane'

type Dane = Pick<StanOsob, 'drzewo' | 'relacje'>

export interface Krewni { ojciec?: string; matka?: string; malzonkowie: string[]; dzieci: string[] }

export function krewniOsoby(s: Dane, id: string, widac: (x: string) => boolean): Krewni {
    const jest = (x: string | undefined): x is string => !!x && s.drzewo.osoby.has(x) && widac(x)
    const rel = s.relacje.get(id), f = rel?.rodzice[0]
    const m = rel?.malzenstwa ?? []
    return {
        ...(jest(f?.maz) ? { ojciec: f!.maz } : {}), ...(jest(f?.zona) ? { matka: f!.zona } : {}),
        malzonkowie: [...new Set(m.map((r) => (r.maz === id ? r.zona : r.maz)).filter(jest))],
        dzieci: [...new Set(m.flatMap((r) => r.dzieci).filter(jest))],
    }
}

/** „rodzice: Jan Kowalski, Anna Nowak · mąż: Piotr Wzorcowy · dzieci: 3”; bez krewnych widocznych dla czytelnika – pusty. */
export function opisKrewnych(s: Dane, id: string, widac: (x: string) => boolean): string {
    const k = krewniOsoby(s, id, widac)
    const nazwa = (x: string) => nazwaOsoby(s.drzewo.osoby.get(x)!)
    const plec = s.drzewo.osoby.get(id)?.plec
    const ile = k.malzonkowie.length
    const slowo = plec === 'M' ? (ile > 1 ? 'żony' : 'żona') : plec === 'K' ? (ile > 1 ? 'mężowie' : 'mąż') : ile > 1 ? 'małżonkowie' : 'małżonek'
    return [
        k.ojciec && k.matka ? `rodzice: ${nazwa(k.ojciec)}, ${nazwa(k.matka)}` : k.ojciec ? `ojciec: ${nazwa(k.ojciec)}` : k.matka ? `matka: ${nazwa(k.matka)}` : '',
        ile > 0 && `${slowo}: ${k.malzonkowie.map(nazwa).join(', ')}`,
        k.dzieci.length > 0 && `dzieci: ${k.dzieci.length}`,
    ].filter(Boolean).join(' · ')
}

export type Kierunek = 'wstecz' | 'naprzod'

/**
 * Ile kolejnych pokoleń rozwinie się od osoby: w dół dzieci, wnuki…, w górę rodzice, dziadkowie… Kto jest niewidoczny dla czytelnika,
 * na drzewie kończy gałąź szarą kartą – liczy się jako pokolenie, ale dalej niż on nie zaglądamy.
 */
export function licznikPokolen(s: Dane, widac: (x: string) => boolean): (id: string, kierunek: Kierunek) => number {
    const pamiec = new Map<string, number>()
    const dalej = (id: string, k: Kierunek): string[] => {
        const rel = s.relacje.get(id), f = rel?.rodzice[0]
        return (k === 'wstecz' ? [f?.maz, f?.zona] : (rel?.malzenstwa ?? []).flatMap((r) => r.dzieci)).filter((x): x is string => !!x && s.drzewo.osoby.has(x))
    }
    const licz = (id: string, k: Kierunek): number => {
        if (!widac(id)) return 0
        const klucz = `${k}:${id}`, z = pamiec.get(klucz)
        if (z !== undefined) return z
        pamiec.set(klucz, 0) // błędne kółko w danych (przodek własnym potomkiem) nie zapętla liczenia
        const n = Math.max(0, ...dalej(id, k).map((x) => 1 + licz(x, k)))
        pamiec.set(klucz, n)
        return n
    }
    return licz
}
