// Dane ekranu „kalendarz rocznic” w panelu – bez klucza i skrótów haseł (te nie wychodzą z serwera).
import { sladImportu, stanOsob } from '../osoby/dane'
import { czyZyje, lataZycia, nazwaOsoby, zdarzenie } from '../osoby/model'
import { porownajPl } from '../tekst'
import { adresPubliczny, wczytajUstawienia, wskazaniePewne, wyborZ, zastosujZmiane, type ZmianaUstawien } from './dane'
import { KALENDARZE, type Kalendarz, type RodzajRocznicy, type UstawieniaKalendarza, type Wskazanie, type Zakres } from './ustawienia'
import { dzisWPolsce, osobyZakresu, pelnyDzien, policz, przesun, wydarzenia, type LiczbyKalendarza } from './wydarzenia'

export interface OsobaKalendarza {
    id: string; nazwa: string; lata: string; miejsce: string; plec: string; widocznosc: string; nr: null
    zyje: boolean
    /** pełna data urodzenia – bez niej urodzin nie da się pokazać */
    dzienUrodzenia: boolean
}
export interface UstawieniaPanelu {
    wersja: number
    rodzaje: UstawieniaKalendarza['rodzaje']; osoba: string | null; zakres: Zakres
    zyjacy: string[]; dodane: string[]; wylaczone: string[]
    /** po ponownym imporcie nie wiadomo, czy to ta sama osoba – nie działa do potwierdzenia */
    wstrzymane: string[]
    adresy: Partial<Record<Kalendarz, { adres: string; utworzono: string }>>
}
export interface WierszPodgladu { dnia: string; kalendarz: Kalendarz; rodzaj: RodzajRocznicy; tytul: string; kolejnosc: number }
export interface Podglad {
    od: string
    liczby: Record<Kalendarz, LiczbyKalendarza>
    /** osób w zakresie i ilu z nich to żyjący niezaznaczeni – tych kalendarz nie pokaże */
    zakres: { osob: number; zyjacyNiezaznaczeni: number }
    dni30: WierszPodgladu[]
}

const slad = async () => (await sladImportu())?.data ?? ''

export async function dlaPanelu(u: UstawieniaKalendarza): Promise<UstawieniaPanelu> {
    const [s, sl] = await Promise.all([stanOsob(), slad()])
    const ids = (L: Wskazanie[]) => L.map((w) => w.id)
    const adresy: UstawieniaPanelu['adresy'] = {}
    for (const k of Object.keys(KALENDARZE) as Kalendarz[]) { const a = u.adresy[k]; if (a) adresy[k] = { adres: adresPubliczny(a.id), utworzono: a.utworzono } }
    return {
        wersja: u.wersja, rodzaje: u.rodzaje, osoba: u.osoba, zakres: u.zakres, zyjacy: ids(u.zyjacy), dodane: ids(u.dodane), wylaczone: ids(u.wylaczone), adresy,
        wstrzymane: [...new Set([...u.zyjacy, ...u.dodane, ...u.wylaczone].filter((w) => !wskazaniePewne(w, s.drzewo.osoby.get(w.id), u.klucz, sl)).map((w) => w.id))],
    }
}

export async function osobyKalendarza(): Promise<OsobaKalendarza[]> {
    const s = await stanOsob(), rok = Number(dzisWPolsce().slice(0, 4))
    return [...s.drzewo.osoby.values()].map((o): OsobaKalendarza => ({
        id: o.id, nazwa: nazwaOsoby(o), lata: lataZycia(o), miejsce: zdarzenie(o, 'urodzenie', 'chrzest')?.miejsce?.split(',')[0] ?? '', plec: o.plec,
        widocznosc: s.widocznosc(o.id), nr: null, zyje: czyZyje(o, s.lata.get(o.id), rok), dzienUrodzenia: !!pelnyDzien(zdarzenie(o, 'urodzenie')),
    })).sort((a, b) => porownajPl(a.nazwa, b.nazwa))
}

/** Podgląd dla ustawień zapisanych albo jeszcze niezapisanych (zmiana z formularza) – nic nie zapisuje. */
export async function podglad(zmiana?: ZmianaUstawien): Promise<Podglad> {
    const [s, sl] = await Promise.all([stanOsob(), slad()])
    const zapisane = wczytajUstawienia(), u = zmiana ? zastosujZmiane(zapisane, zmiana, s.drzewo.osoby, sl) : zapisane
    const w = wyborZ(u, s.drzewo.osoby, sl), od = dzisWPolsce(), rok = Number(od.slice(0, 4))
    const L = wydarzenia(s, w, od, przesun(od, 364), rok)
    const ile = (k: Kalendarz) => policz(L.filter((x) => x.kalendarz === k), od, 365)
    const zakres = osobyZakresu(s, u.zakres, u.osoba), do30 = przesun(od, 29)
    return {
        od, liczby: { kartki: ile('kartki'), zyjacy: ile('zyjacy') },
        zakres: { osob: zakres.size, zyjacyNiezaznaczeni: [...zakres].filter((id) => czyZyje(s.drzewo.osoby.get(id)!, s.lata.get(id), rok) && !w.zyjacy.has(id)).length },
        dni30: L.filter((x) => x.dnia <= do30).map(({ dnia, kalendarz, rodzaj, tytul, kolejnosc }) => ({ dnia, kalendarz, rodzaj, tytul, kolejnosc })),
    }
}
