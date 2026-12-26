// Kręgi pokrewieństwa (życzenie właściciela 26.12): „urodziny rodzeństwa dziadków z małżonkami – tak, ich dzieci i wnuków – nie”.
// Czysty plik wspólny dla serwera i panelu. Krąg żyjących tylko zaznacza konkretne osoby (lista `zyjacy`), sam nikogo nie pokazuje:
// ktoś nowy w drzewie, kto pasuje do włączonego kręgu, czeka na potwierdzenie. Krąg zmarłych działa jak zakres – od razu.

/** Krąg z odległości: `a` pokoleń w górę do wspólnego przodka, `b` w dół do osoby. */
export function kragKrewnego(a: number, b: number): string {
    if (a === 0) return b === 0 ? 'ja' : b === 1 ? 'dzieci' : 'wnuki'
    if (b === 0) return `p${Math.min(a, 5)}`
    // rodzeństwo przodka z pokolenia a − 1 i jego potomkowie
    return `${b === 1 ? 'r' : b === 2 ? 'd' : 'w'}${Math.min(a - 1, 5)}`
}

const rodzenstwa = (n: number, czyje: string): [string, string][] => [[`r${n}`, czyje], [`d${n}`, 'ich dzieci'], [`w${n}`, 'ich wnuki i dalej']]
/** Wiersze ekranu: nazwa, a w niej kręgi od najbliższego. */
export const KREGI: { nazwa: string; kregi: [string, string][] }[] = [
    { nazwa: 'najbliżsi', kregi: [['ja', 'ta osoba'], ['malzonek', 'mąż / żona'], ['dzieci', 'dzieci'], ['wnuki', 'wnuki i dalej']] },
    { nazwa: 'rodzeństwo', kregi: rodzenstwa(0, 'rodzeństwo') },
    { nazwa: 'rodzice', kregi: [['p1', 'rodzice'], ...rodzenstwa(1, 'rodzeństwo rodziców')] },
    { nazwa: 'dziadkowie', kregi: [['p2', 'dziadkowie'], ...rodzenstwa(2, 'rodzeństwo dziadków')] },
    { nazwa: 'pradziadkowie', kregi: [['p3', 'pradziadkowie'], ...rodzenstwa(3, 'rodzeństwo pradziadków')] },
    { nazwa: 'prapradziadkowie', kregi: [['p4', 'prapradziadkowie'], ...rodzenstwa(4, 'rodzeństwo prapradziadków')] },
    { nazwa: 'dalsi przodkowie', kregi: [['p5', 'dalsi przodkowie'], ...rodzenstwa(5, 'ich rodzeństwo')] },
    { nazwa: 'rodzina małżonka', kregi: [['tesciowie', 'rodzice małżonka'], ['szwagrowie', 'rodzeństwo małżonka']] },
]
export const KLUCZE_KREGOW: ReadonlySet<string> = new Set(KREGI.flatMap((w) => w.kregi.map(([k]) => k)))
export const poprawKregi = (x: unknown): string[] => [...new Set((Array.isArray(x) ? x : []).filter((k): k is string => typeof k === 'string' && KLUCZE_KREGOW.has(k)))]

/** Do którego kręgu należy osoba; `malzonek` – nie sama, tylko jako mąż albo żona kogoś z kręgu. */
export interface Miejsce { krag: string; malzonek: boolean }
export const wKregach = (m: Miejsce | undefined, wlaczone: readonly string[], malzonkowie: boolean) => !!m && wlaczone.includes(m.krag) && (malzonkowie || !m.malzonek)

/** Kręgi żyjących: włączone, „z małżonkami” i osoby z kręgu, których właściciel nie chce (żeby panel o nie nie pytał). */
export interface KregiZyjacych { wlaczone: string[]; malzonkowie: boolean; pomijani: string[] }
export interface Zaznaczenie { zyjacy: string[]; kregiZyjacych: KregiZyjacych }

const bez = (L: string[], x: ReadonlySet<string>) => L.filter((i) => !x.has(i))
const plus = (L: string[], x: Iterable<string>) => [...new Set([...L, ...x])]
const osobyKregow = (miejsca: ReadonlyMap<string, Miejsce>, zyja: ReadonlySet<string>, kregi: string[], malzonkowie: boolean) =>
    new Set([...miejsca].filter(([id, m]) => zyja.has(id) && wKregach(m, kregi, malzonkowie)).map(([id]) => id))

/** Włączenie kręgu zaznacza wszystkich żyjących z niego, wyłączenie – odznacza (także pojedynczo zaznaczonych z tego kręgu). */
export function przelaczKrag(z: Zaznaczenie, krag: string, miejsca: ReadonlyMap<string, Miejsce>, zyja: ReadonlySet<string>): Zaznaczenie {
    const k = z.kregiZyjacych, wl = !k.wlaczone.includes(krag)
    const osoby = osobyKregow(miejsca, zyja, [krag], wl ? k.malzonkowie : true)
    return {
        zyjacy: wl ? plus(z.zyjacy, osoby) : bez(z.zyjacy, osoby),
        kregiZyjacych: { ...k, wlaczone: wl ? [...k.wlaczone, krag] : k.wlaczone.filter((x) => x !== krag), pomijani: bez(k.pomijani, osoby) },
    }
}
export function przelaczMalzonkow(z: Zaznaczenie, miejsca: ReadonlyMap<string, Miejsce>, zyja: ReadonlySet<string>): Zaznaczenie {
    const k = z.kregiZyjacych, wl = !k.malzonkowie
    const osoby = new Set([...osobyKregow(miejsca, zyja, k.wlaczone, true)].filter((id) => miejsca.get(id)!.malzonek))
    return { zyjacy: wl ? plus(z.zyjacy, osoby) : bez(z.zyjacy, osoby), kregiZyjacych: { ...k, malzonkowie: wl, pomijani: bez(k.pomijani, osoby) } }
}
export function zaznacz(z: Zaznaczenie, ids: string[]): Zaznaczenie {
    return { zyjacy: plus(z.zyjacy, ids), kregiZyjacych: { ...z.kregiZyjacych, pomijani: bez(z.kregiZyjacych.pomijani, new Set(ids)) } }
}
/** Odznaczenie osoby z włączonego kręgu zapamiętuje ją jako pomijaną – krąg zostaje włączony, a panel o nią nie pyta. */
export function odznacz(z: Zaznaczenie, ids: string[], miejsca: ReadonlyMap<string, Miejsce>): Zaznaczenie {
    const k = z.kregiZyjacych, zKregu = ids.filter((id) => wKregach(miejsca.get(id), k.wlaczone, k.malzonkowie))
    return { zyjacy: bez(z.zyjacy, new Set(ids)), kregiZyjacych: { ...k, pomijani: plus(k.pomijani, zKregu) } }
}
/** Żyjący z włączonych kręgów, o których właściciel jeszcze nie zdecydował (np. dopisani później do drzewa). */
export function nowiWKregach(z: Zaznaczenie, miejsca: ReadonlyMap<string, Miejsce>, zyja: ReadonlySet<string>): string[] {
    const k = z.kregiZyjacych
    return [...osobyKregow(miejsca, zyja, k.wlaczone, k.malzonkowie)].filter((id) => !z.zyjacy.includes(id) && !k.pomijani.includes(id))
}
