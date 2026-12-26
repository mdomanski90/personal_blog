// Dane ekranu „kalendarz rocznic” w panelu – bez klucza i skrótów haseł (te nie wychodzą z serwera).
import { sladImportu, stanOsob } from '../osoby/dane'
import { czyZyje, lataZycia, nazwaOsoby, zdarzenie } from '../osoby/model'
import { porownajPl } from '../tekst'
import { adresPubliczny, wczytajUstawienia, wskazaniePewne, wyborZ, zastosujZmiane, type ZmianaUstawien } from './dane'
import { nazwaZRodem } from '../osoby/nazwisko-zony'
import { KREGI, type KregiZyjacych } from './kregi'
import { miejscaWKregach, type MiejsceZOpisem } from './pokrewienstwo'
import { KALENDARZE, kluczRocznicy, type Kalendarz, type RodzajRocznicy, type UstawieniaKalendarza, type Wskazanie, type Zakres } from './ustawienia'
import { dzisWPolsce, osobyZakresu, pelnyDzien, policz, przesun, wydarzenia, zmarliWWyborze, type LiczbyKalendarza } from './wydarzenia'

export interface OsobaKalendarza {
    id: string; nazwa: string; /** nazwisko z drzewa – żona jest pokazana z nazwiskiem męża, a szuka się po obu */ wDrzewie: string; lata: string; miejsce: string; plec: string; widocznosc: string; nr: null
    zyje: boolean
    /** pełna data urodzenia – bez niej urodzin nie da się pokazać */
    dzienUrodzenia: boolean
}
export interface UstawieniaPanelu {
    wersja: number
    rodzaje: UstawieniaKalendarza['rodzaje']; osoba: string | null; zakres: Zakres
    zyjacy: string[]; dodane: string[]; wylaczone: string[]; pominiete: string[]
    kregiZyjacych: KregiZyjacych
    /** po ponownym imporcie nie wiadomo, czy to ta sama osoba – nie działa do potwierdzenia */
    wstrzymane: string[]
    adresy: Partial<Record<Kalendarz, { adres: string; utworzono: string }>>
}
export interface WierszPrzegladu {
    klucz: string; dnia: string; kalendarz: Kalendarz; rodzaj: RodzajRocznicy; tytul: string; lata: string | null
    /** kim jest dla osoby, od której liczone jest pokrewieństwo; null – bez pokrewieństwa albo osoba niewskazana */
    ktoTo: string | null
    osoby: { id: string; nazwa: string }[]
}
export interface Podglad {
    od: string
    /** oba kalendarze razem – dzień z 2 kartkami i 3 urodzinami to 5 */
    liczby: LiczbyKalendarza
    wydarzen: Record<Kalendarz, number>
    /** osoby z wyboru „zmarli”, które serwis uważa za żyjące i których nie zaznaczono – kalendarz ich nie pokaże */
    zyjacyWZakresie: string[]
    /** zmarli objęci wyborem, od najbliższego kręgu; `rocznic` – ile kartek w najbliższym roku (0 – np. bez pełnej daty) */
    zmarli: { id: string; rocznic: number }[]
    /** cały rok razem z wykluczonymi – panel sam je oddziela, więc wykluczenie widać od razu */
    rok: WierszPrzegladu[]
    /** od kogo policzono kręgi i gdzie kto w nich jest */
    osoba: string | null
    miejsca: Record<string, MiejsceZOpisem>
}

const slad = async () => (await sladImportu())?.data ?? ''

export async function dlaPanelu(u: UstawieniaKalendarza): Promise<UstawieniaPanelu> {
    const [s, sl] = await Promise.all([stanOsob(), slad()])
    const ids = (L: Wskazanie[]) => L.map((w) => w.id)
    const adresy: UstawieniaPanelu['adresy'] = {}
    for (const k of Object.keys(KALENDARZE) as Kalendarz[]) { const a = u.adresy[k]; if (a) adresy[k] = { adres: adresPubliczny(a.id), utworzono: a.utworzono } }
    return {
        wersja: u.wersja, rodzaje: u.rodzaje, osoba: u.osoba, zakres: u.zakres, zyjacy: ids(u.zyjacy), dodane: ids(u.dodane), wylaczone: ids(u.wylaczone), pominiete: u.pominiete, kregiZyjacych: u.kregiZyjacych, adresy,
        wstrzymane: [...new Set([...u.zyjacy, ...u.dodane, ...u.wylaczone].filter((w) => !wskazaniePewne(w, s.drzewo.osoby.get(w.id), u.klucz, sl)).map((w) => w.id))],
    }
}

export async function osobyKalendarza(): Promise<OsobaKalendarza[]> {
    const s = await stanOsob(), rok = Number(dzisWPolsce().slice(0, 4))
    return [...s.drzewo.osoby.values()].map((o): OsobaKalendarza => ({
        id: o.id, nazwa: nazwaZRodem(s, o), wDrzewie: nazwaOsoby(o), lata: lataZycia(o), miejsce: zdarzenie(o, 'urodzenie', 'chrzest')?.miejsce?.split(',')[0] ?? '', plec: o.plec,
        widocznosc: s.widocznosc(o.id), nr: null, zyje: czyZyje(o, s.lata.get(o.id), rok), dzienUrodzenia: !!pelnyDzien(zdarzenie(o, 'urodzenie')),
    })).sort((a, b) => porownajPl(a.wDrzewie, b.wDrzewie))
}

/** Podgląd dla ustawień zapisanych albo jeszcze niezapisanych (zmiana z formularza) – nic nie zapisuje. */
export async function podglad(zmiana?: ZmianaUstawien): Promise<Podglad> {
    const [s, sl] = await Promise.all([stanOsob(), slad()])
    const zapisane = wczytajUstawienia(), u = zmiana ? zastosujZmiane(zapisane, zmiana, s.drzewo.osoby, sl) : zapisane
    const w = wyborZ(u, s.drzewo.osoby, sl), od = dzisWPolsce(), rok = Number(od.slice(0, 4))
    const L = wydarzenia(s, w, od, przesun(od, 364), rok)
    const ile = (k: Kalendarz) => L.filter((x) => x.kalendarz === k).length
    const zakres = osobyZakresu(s, u.zakres, u.osoba)
    const miejsca = u.osoba ? miejscaWKregach({ osoby: s.drzewo.osoby, relacje: s.relacje }, u.osoba) : new Map<string, MiejsceZOpisem>()
    const kolejnosc = KREGI.flatMap((k) => k.kregi.map(([x]) => x))
    const blisko = (id: string) => { const m = miejsca.get(id); return m ? kolejnosc.indexOf(m.krag) * 2 + Number(m.malzonek) : Infinity }
    const rocznic = new Map<string, number>()
    for (const x of L) if (x.kalendarz === 'kartki') for (const id of x.osoby) rocznic.set(id, (rocznic.get(id) ?? 0) + 1)
    const nazwisko = (id: string) => nazwaOsoby(s.drzewo.osoby.get(id)!)
    const odNajblizszych = (a: string, b: string) => (blisko(a) === blisko(b) ? 0 : blisko(a) - blisko(b)) || porownajPl(nazwisko(a), nazwisko(b))
    const wszystkie = w.wylaczone.size || w.pominiete.size ? wydarzenia(s, { ...w, wylaczone: new Set(), pominiete: new Set() }, od, przesun(od, 364), rok) : L
    return {
        od, liczby: policz(L, od, 365), wydarzen: { kartki: ile('kartki'), zyjacy: ile('zyjacy') },
        zyjacyWZakresie: [...zakres].filter((id) => czyZyje(s.drzewo.osoby.get(id)!, s.lata.get(id), rok) && !w.zyjacy.has(id) && !w.wylaczone.has(id)).sort(odNajblizszych),
        zmarli: [...zmarliWWyborze(s, w, rok, zakres)].sort(odNajblizszych).map((id) => ({ id, rocznic: rocznic.get(id) ?? 0 })),
        osoba: u.osoba, miejsca: Object.fromEntries(miejsca),
        rok: wszystkie.map(({ dnia, kalendarz, rodzaj, tytul, lata, ktoTo, osoby }) => ({
            klucz: kluczRocznicy(rodzaj, osoby), dnia, kalendarz, rodzaj, tytul, lata, ktoTo, osoby: osoby.map((id) => ({ id, nazwa: nazwaZRodem(s, s.drzewo.osoby.get(id)!) })),
        })),
    }
}
