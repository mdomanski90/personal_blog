// Warsztat (decyzja 25.12, wariant B): wspólna edycja jednej pozycji – materiału, osoby. Szkic zapisuje się sam na serwerze
// (osobny dla każdego konta), a czytelnik widzi zmiany dopiero po „zapisz”. Jedno miejsce dla: cofnij/ponów, stanu zapisu, pracy bez
// internetu i łączenia ze zmianami innej osoby. Zwykła klasa bez Reacta – testowana bez przeglądarki (edycja.test.ts);
// w panelu używa jej app/keystatic/wspolne/useEdycja.ts.
import { rowne, scal3, wstaw, type Roznica } from './scal'

export interface Szkic<T, W> { czas: string; dane: T; baza: T; wersja: W }
export type Wczytane<T, W> = { ok: true; dane: T; wersja: W; zapisano?: string | null } | { ok: false; blad: string }
export type Zapisane<T, W> = { ok: true; dane: T; wersja: W; komunikat?: string } | { ok: false; konflikt?: boolean; blad: string }

export interface Zrodla<T, W> {
    wczytaj: () => Promise<Wczytane<T, W>>
    /** zapis całości z wersją z wczytania; konflikt – nic nie zapisano */
    zapisz: (dane: T, baza: T, wersja: W) => Promise<Zapisane<T, W>>
    /** pola niepodzielne przy łączeniu wersji (lib/panel/scal.ts) */
    calosci?: readonly string[]
    szkic: { wczytaj: () => Promise<Szkic<T, W> | null>; zapisz: (s: Omit<Szkic<T, W>, 'czas'>) => Promise<string | null>; usun: () => Promise<void> }
}

export type StanEdycji = 'wczytuje' | 'blad' | 'zapisane' | 'zmiany' | 'zapisuje' | 'offline' | 'konflikt'
export interface Widok<T> {
    stan: StanEdycji
    dane: T | null
    baza: T | null
    cofnij: boolean
    ponow: boolean
    /** czas ostatniego szkicu na serwerze */
    szkic: string | null
    /** czas ostatniego zapisu widocznego dla czytelnika */
    zapisano: string | null
    komunikat: string
    blad: string
    roznice: Roznica[]
}

const MAKS_HISTORII = 200
/** pisanie w tym samym polu bez dłuższej przerwy to jeden krok „cofnij” */
const PRZERWA = 1200

export class Edycja<T extends object, W> {
    private widok: Widok<T> = { stan: 'wczytuje', dane: null, baza: null, cofnij: false, ponow: false, szkic: null, zapisano: null, komunikat: '', blad: '', roznice: [] }
    private wersja: W | null = null
    private wstecz: T[] = []
    private naprzod: T[] = []
    private ostatnia: { pole: string; czas: number } | null = null
    private sluchacze = new Set<() => void>()
    private zegar: ReturnType<typeof setTimeout> | null = null
    private szkicWyslany: T | null = null
    private wysylanie: Promise<void> | null = null
    private trwaZapis: Promise<boolean> | null = null

    constructor(private zrodla: Zrodla<T, W>, private zwloka = 800, private ponowienie = 5000) {}

    // ---------- dla useSyncExternalStore ----------
    subskrybuj = (f: () => void) => { this.sluchacze.add(f); return () => { this.sluchacze.delete(f) } }
    podglad = () => this.widok
    private ustaw(z: Partial<Widok<T>>) {
        this.widok = { ...this.widok, ...z, cofnij: this.wstecz.length > 0, ponow: this.naprzod.length > 0 }
        this.sluchacze.forEach((f) => f())
    }

    /** Czy zamknięcie karty zgubiłoby coś, czego nie ma jeszcze ani w zapisie, ani w szkicu na serwerze. */
    grozaStrata = () => !!this.widok.dane && this.brudne() && !rowne(this.widok.dane, this.szkicWyslany)
    brudne = () => !!this.widok.dane && !!this.widok.baza && !rowne(this.widok.dane, this.widok.baza)

    async wczytaj(): Promise<void> {
        const [w, s] = await Promise.all([this.zrodla.wczytaj(), this.zrodla.szkic.wczytaj().catch(() => null)])
        if (!w.ok) { this.ustaw({ stan: 'blad', blad: w.blad }); return }
        this.wersja = w.wersja
        this.wstecz = []; this.naprzod = []
        const wspolne = { baza: w.dane, zapisano: w.zapisano ?? null, blad: '', komunikat: '' }
        if (!s || rowne(s.dane, s.baza)) { this.szkicWyslany = null; this.ustaw({ ...wspolne, stan: 'zapisane', dane: w.dane, szkic: null, roznice: [] }); return }
        const { wynik, roznice } = rowne(s.wersja, w.wersja) ? { wynik: s.dane, roznice: [] } : scal3(s.baza, s.dane, w.dane, this.zrodla.calosci)
        this.szkicWyslany = rowne(s.wersja, w.wersja) ? s.dane : null
        this.ustaw({ ...wspolne, dane: wynik, szkic: s.czas, roznice, stan: roznice.length ? 'konflikt' : rowne(wynik, w.dane) ? 'zapisane' : 'zmiany', komunikat: 'Wczytano Twój niezapisany szkic.' })
        if (this.widok.stan === 'zapisane') void this.sprzatnijSzkic()
        else if (!this.szkicWyslany) this.zaplanuj()
    }

    /** Zmiana danych. `pole` – kolejne zmiany tego samego pola łączą się w jeden krok „cofnij”. `krok` false – bez kroku (ruch myszą
     *  w trakcie przeciągania; po puszczeniu edytor woła `zapamietaj` ze stanem sprzed ruchu). */
    zmien = (f: (d: T) => T, pole = '', krok = true) => {
        const d = this.widok.dane
        if (!d) return
        const n = f(d)
        if (n === d || rowne(n, d)) return
        if (!krok) { this.poZmianie(n); return }
        const teraz = Date.now()
        const ciag = !!pole && this.ostatnia?.pole === pole && teraz - this.ostatnia.czas < PRZERWA && this.wstecz.length > 0
        if (!ciag) { this.wstecz.push(d); if (this.wstecz.length > MAKS_HISTORII) this.wstecz.shift() }
        this.naprzod = []
        this.ostatnia = { pole, czas: teraz }
        this.poZmianie(n)
    }
    zapamietaj = (przed: T) => { if (!this.widok.dane || rowne(przed, this.widok.dane)) return; this.wstecz.push(przed); if (this.wstecz.length > MAKS_HISTORII) this.wstecz.shift(); this.naprzod = []; this.ostatnia = null; this.poZmianie(this.widok.dane) }
    cofnij = () => { const p = this.wstecz.pop(); if (!p || !this.widok.dane) return; this.naprzod.push(this.widok.dane); this.ostatnia = null; this.poZmianie(p) }
    ponow = () => { const p = this.naprzod.pop(); if (!p || !this.widok.dane) return; this.wstecz.push(this.widok.dane); this.ostatnia = null; this.poZmianie(p) }

    private poZmianie(dane: T) {
        const czyste = rowne(dane, this.widok.baza)
        const roznice = this.widok.roznice
        this.ustaw({ dane, komunikat: '', stan: this.trwaZapis ? 'zapisuje' : roznice.length ? 'konflikt' : czyste ? 'zapisane' : this.widok.stan === 'offline' ? 'offline' : 'zmiany' })
        this.zaplanuj()
    }

    // ---------- szkic ----------
    private zaplanuj(za = this.zwloka) {
        if (this.zegar) clearTimeout(this.zegar)
        this.zegar = setTimeout(() => { this.zegar = null; void this.wyslijSzkic() }, za)
    }
    /** Szkic od razu (przejście na inną stronę panelu, przed operacją na serwerze). */
    wyslijSzkic = async (): Promise<void> => {
        if (this.wysylanie) { await this.wysylanie; if (this.zegar === null && this.grozaStrata()) return this.wyslijSzkic(); return }
        const { dane, baza } = this.widok
        if (!dane || !baza || this.trwaZapis) return
        if (rowne(dane, baza)) { await this.sprzatnijSzkic(); return }
        if (rowne(dane, this.szkicWyslany)) return
        this.wysylanie = (async () => {
            const czas = await this.zrodla.szkic.zapisz({ dane, baza, wersja: this.wersja as W }).catch(() => null)
            if (czas) {
                this.szkicWyslany = dane
                this.ustaw({ szkic: czas, ...(this.widok.stan === 'offline' ? { stan: this.widok.roznice.length ? 'konflikt' as const : 'zmiany' as const } : {}) })
            } else if (this.brudne()) { this.ustaw({ stan: this.widok.stan === 'konflikt' ? 'konflikt' : 'offline' }); this.zaplanuj(this.ponowienie) }
        })().finally(() => { this.wysylanie = null })
        await this.wysylanie
    }
    private async sprzatnijSzkic() {
        this.szkicWyslany = null
        if (this.widok.szkic === null) return
        this.ustaw({ szkic: null })
        await this.zrodla.szkic.usun().catch(() => {})
    }
    /** Porzuca niezapisane zmiany i wraca do tego, co widzi czytelnik. */
    porzuc = async () => {
        if (!this.widok.baza || !this.widok.dane) return
        this.wstecz.push(this.widok.dane); this.naprzod = []; this.ostatnia = null
        this.ustaw({ roznice: [] })
        this.poZmianie(this.widok.baza)
        await this.wyslijSzkic()
    }

    // ---------- zapis ----------
    /** true – zapisane (albo nie było czego); false – nic nie zapisano, zmiany zostają. */
    zapisz = (): Promise<boolean> => {
        if (this.trwaZapis) return this.trwaZapis
        const { dane, roznice } = this.widok
        if (!dane) return Promise.resolve(false)
        if (roznice.length) return Promise.resolve(false)
        if (!this.brudne()) return Promise.resolve(true)
        this.ustaw({ stan: 'zapisuje', blad: '', komunikat: '' })
        this.trwaZapis = this.wykonajZapis(true).catch((e: unknown) => { this.ustaw({ blad: e instanceof Error ? e.message : String(e) }); return false })
            .finally(() => {
                this.trwaZapis = null
                const w = this.widok
                this.ustaw({ stan: w.roznice.length ? 'konflikt' : this.brudne() ? 'zmiany' : 'zapisane' })
                this.zaplanuj(this.brudne() ? this.zwloka : 0)
            })
        return this.trwaZapis
    }
    private async wykonajZapis(ponawiaj: boolean): Promise<boolean> {
        const dane = this.widok.dane!, baza = this.widok.baza!
        const w = await this.zrodla.zapisz(dane, baza, this.wersja as W)
        if (w.ok) {
            // wpisane w trakcie zapisu zostaje; reszta – dokładnie to, co zapisał serwer
            const teraz = this.widok.dane!
            this.wersja = w.wersja
            this.ustaw({ baza: w.dane, dane: teraz === dane ? w.dane : scal3(dane, teraz, w.dane, this.zrodla.calosci).wynik, zapisano: new Date().toISOString(), blad: '', komunikat: w.komunikat ?? this.widok.komunikat })
            return true
        }
        if (!w.konflikt) { this.ustaw({ blad: w.blad }); return false }
        const s = await this.zrodla.wczytaj()
        if (!s.ok) { this.ustaw({ blad: s.blad }); return false }
        const { wynik, roznice } = scal3(baza, this.widok.dane!, s.dane, this.zrodla.calosci)
        this.wersja = s.wersja
        // „cofnij” sprzed połączenia zdjęłoby także cudze zmiany – historia zaczyna się od nowa
        this.wstecz = []; this.naprzod = []; this.szkicWyslany = null
        this.ustaw({ baza: s.dane, dane: wynik, roznice, zapisano: s.zapisano ?? this.widok.zapisano, komunikat: roznice.length ? 'Ktoś zapisał tę pozycję w międzyczasie. Nic nie zostało nadpisane – wybierz wersję w oknie „porównaj”.' : 'Połączono ze zmianami, które ktoś zapisał w międzyczasie.' })
        if (roznice.length) return false
        if (!this.brudne()) return true
        if (ponawiaj) return this.wykonajZapis(false)
        this.ustaw({ blad: w.blad })
        return false
    }

    /** Okno „porównaj”: wybór przy każdej różnicy; po ostatnim stan wraca do „niezapisane zmiany”. */
    rozstrzygnij = (wybory: ('moje' | 'ich')[]) => {
        const { roznice, dane } = this.widok
        if (!dane || wybory.length !== roznice.length) return
        const n = roznice.reduce((d, r, i) => (wybory[i] === 'ich' ? wstaw(d, r.sciezka, r.ich) : d), dane)
        this.wstecz.push(dane); this.naprzod = []; this.ostatnia = null
        this.ustaw({ roznice: [] })
        this.poZmianie(n)
    }

    /** Po operacji, którą serwer zapisał poza edytorem (np. nowe powiązanie rodzinne): nowy stan serwera, moje zmiany zostają. */
    odswiez = async (): Promise<void> => {
        const s = await this.zrodla.wczytaj()
        const { dane, baza } = this.widok
        if (!s.ok || !dane || !baza) { if (!s.ok) this.ustaw({ blad: s.blad }); return }
        const { wynik, roznice } = scal3(baza, dane, s.dane, this.zrodla.calosci)
        this.wersja = s.wersja
        if (!rowne(baza, s.dane)) { this.wstecz = []; this.naprzod = []; this.szkicWyslany = null }
        const r = [...this.widok.roznice, ...roznice]
        this.ustaw({ baza: s.dane, dane: wynik, roznice: r, stan: r.length ? 'konflikt' : rowne(wynik, s.dane) ? 'zapisane' : 'zmiany' })
        this.zaplanuj()
    }
    zniszcz() { if (this.zegar) clearTimeout(this.zegar); this.zegar = null; this.sluchacze.clear() }
}
