'use client'

// Drzewa osób (HTML z lib/osoby/drzewo.ts – układ i linie liczone na serwerze). Tu tylko obsługa w przeglądarce:
// pasek nad drzewem, przesuwanie myszą, wyśrodkowanie na osobie, strzałki między kartami i „pełny ekran” (Esc / ✕ zamyka).
// P4 (makieta, plansza 5): pasek „przodkowie [−] N [+]”, „potomkowie [−] N [+]”, „rodzeństwo”, „A− A+”, „pełny ekran ⤢”.
//  - krok = 1 pokolenie, N = pokolenia faktycznie pokazane, „+” szary, gdy dalej nikogo nie ma (VIEW-05);
//  - na karcie osoby krok zmienia adres (?wstecz=&naprzod=&rodzenstwo=1 – link pamięta ustawienie), a drzewo rysuje serwer
//    (`zmien` z DrzewoKarty); na pełnym ekranie – osobne oglądanie, doczytywane tu (DRZ-01), po zamknięciu wraca drzewo z adresu;
//  - A−/A+ = wielkość samego drzewa (--dr-skala, pamiętana), także na karcie; A± strony działa niezależnie;
//  - 25.12 (życzenie właściciela): plakietki „↓ 3 pok.” rozwijają gałąź w miejscu (na karcie i na pełnym ekranie); na pełnym ekranie
//    kliknięcie osoby otwiera na dole jej okienko: krewni, „ustaw w środku”, rozwinięcia, karta osoby – bez wychodzenia z pełnego ekranu;
//  - strzałki: rodzice, dzieci, rodzeństwo i małżonek (VIEW-06, lib/osoby/drzewo-nawigacja.ts), Tab wchodzi na drzewo jednym przystankiem.

import * as React from 'react'
import { pelnyEkran } from '@/lib/ekran'
import { nasluchujSzczypania } from './szczypanie'
import { przewinO, przywrocFokus } from '@/lib/ruch'
import { odmiana } from '@/lib/tekst'
import { DOMYSLNE_NAPRZOD, DOMYSLNE_WSTECZ, krokPokolen, type ParametryDrzewa } from '@/lib/osoby/drzewo-adres'
import { nastepnaKarta, type KartaNaw, type KlawiszStrzalki } from '@/lib/osoby/drzewo-nawigacja'

const SKALE = [0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2]
const KLUCZ_SKALI = 'drzewo-skala'
const STRZALKI: readonly string[] = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
const FORMY_POKOLEN: [string, string, string] = ['pokolenie', 'pokolenia', 'pokoleń']

export interface OpcjeObslugiDrzewa {
    /** karta osoby: zmiana liczby pokoleń / rodzeństwa = nowy adres strony (serwer rysuje drzewo od nowa) */
    zmien?: (p: ParametryDrzewa) => void
    /** PK: otwarcie karty osoby z drzewa z przejściem strony (bez – zwykłe przejście odnośnika) */
    otworz?: (href: string) => void
    /** całe drzewo ma własne przybliżanie (−, +, kółko, dwa palce) */
    wlasnaSkala?: boolean
}

/** Po zmianie adresu drzewo na karcie powstaje od nowa – fokus wraca na ten sam przycisk paska. */
let fokusPo: { figura: string; akcja: string; czas: number } | null = null
const ZAPASOWE: Record<string, string> = { 'wstecz+': 'wstecz-', 'wstecz-': 'wstecz+', 'naprzod+': 'naprzod-', 'naprzod-': 'naprzod+' }

/** Wyśrodkowanie na osobie. 5A (jak przewijanie, scena 10): po zmianie wielkości i doczytaniu pokoleń – płynnie
 *  (przy ograniczeniu ruchu skok); przy wejściu na stronę, otwarciu i zamknięciu pełnego ekranu – od razu. */
function wysrodkuj(przew: HTMLElement, plynnie = false) {
    const glowna = przew.querySelector('.dr-glowna')
    if (!glowna) return
    const a = glowna.getBoundingClientRect(), b = przew.getBoundingClientRect()
    // środek widocznej części – bez przyklejonej kolumny nazw pokoleń
    const kolumna = przew.querySelector('.dr-pokol')?.getBoundingClientRect().width ?? 0
    const left = a.left + a.width / 2 - (b.left + (kolumna + b.width) / 2), top = a.top + a.height / 2 - (b.top + b.height / 2)
    if (plynnie) { przewinO(przew, { left, top }); return }
    przew.scrollLeft += left
    przew.scrollTop += top
}

function przycisk(tekst: string, opis?: string, klasa = ''): HTMLButtonElement {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = tekst
    if (klasa) b.className = klasa
    if (opis) { b.title = opis; b.setAttribute('aria-label', opis) }
    return b
}
function grupa(nazwa: string, klasa: string, ...el: HTMLElement[]): HTMLElement {
    const g = document.createElement('span')
    g.className = `dr-pasek-grupa ${klasa}`.trim()
    g.setAttribute('role', 'group')
    g.setAttribute('aria-label', nazwa)
    g.append(...el)
    return g
}

/** „przodkowie [−] N [+]”: nazwa i krok o jedno pokolenie; N = pokolenia faktycznie pokazane. */
function krok(nazwa: string, akcja: 'wstecz' | 'naprzod', rodzaj: string) {
    const mniej = przycisk('−', `${nazwa}: o jedno pokolenie mniej`)
    mniej.dataset.akcja = `${akcja}-`
    const licz = document.createElement('output')
    licz.className = 'dr-krok-liczba'
    const wiecej = przycisk('+', `${nazwa}: o jedno pokolenie więcej`)
    wiecej.dataset.akcja = `${akcja}+`
    const ramka = document.createElement('span')
    ramka.className = 'k-grupa'
    ramka.append(mniej, licz, wiecej)
    const et = document.createElement('span')
    et.className = 'dr-krok-nazwa'
    et.textContent = nazwa
    const el = document.createElement('span')
    el.className = 'dr-krok'
    el.setAttribute('role', 'group')
    el.setAttribute('aria-label', `${nazwa}, pokolenia`)
    el.append(et, ramka)
    const ustaw = (n: number, jestWiecej: boolean, zajety: boolean) => {
        licz.replaceChildren(String(n))
        const sr = document.createElement('span')
        sr.className = 'dr-sr'
        sr.textContent = ` ${rodzaj}: ${odmiana(n, FORMY_POKOLEN).replace(/^\d+ /, '')}`
        licz.append(sr)
        mniej.disabled = zajety || n <= 0
        wiecej.disabled = zajety || !jestWiecej
        mniej.title = n <= 0 ? `${nazwa}: nie ma mniej` : `${nazwa}: o jedno pokolenie mniej`
        wiecej.title = jestWiecej ? `${nazwa}: o jedno pokolenie więcej` : `${nazwa}: w drzewie nie ma dalszych pokoleń`
    }
    return { el, mniej, wiecej, ustaw }
}

/** Obsługa jednego drzewa. Eksport (DRZ-01, P3): karta osoby wywołuje ją sama przy każdym nowym drzewie (DrzewoKarty) –
 *  po zmianie liczby pokoleń drzewo jest wstawiane od nowa, a efekt strony uruchamia się tylko raz. */
/** pełna szerokość kolumny nazw pokoleń na ekranie (przy A± = 1) i próg zwinięcia – część szerokości okna drzewa
 *  (25 %: drzewo na karcie osoby ok. 700 px i całe drzewo ok. 1000 px zostają z pełnymi nazwami; telefon – skrót) */
const SZER_POKOLEN = 164
const PROG_POKOLEN = 0.25

export function przygotuj(fig: HTMLElement, opcje: OpcjeObslugiDrzewa = {}): () => void {
    const przewOrg = fig.querySelector<HTMLElement>(':scope > .dr-przewijanie')
    if (!przewOrg || fig.dataset.drzewoGotowe) return () => {}
    const przew: HTMLElement = przewOrg
    fig.dataset.drzewoGotowe = '1'
    const wTabeli = fig.classList.contains('dr-w-tabeli')
    // poza pełnym ekranem: na karcie osoby cały pasek, we wpisach tylko „pełny ekran ⤢”
    const tylkoPelny = wTabeli ? '' : 'dr-tylko-pelny'

    const pasek = document.createElement('div')
    pasek.className = 'dr-narzedzia'
    const tytul = document.createElement('b')
    tytul.className = 'dr-pasek-tytul dr-tylko-pelny'
    tytul.textContent = przew.getAttribute('aria-label') ?? 'drzewo'
    const przodkowie = krok('przodkowie', 'wstecz', 'przodkowie')
    const potomkowie = krok('potomkowie', 'naprzod', 'potomkowie')
    const rodz = przycisk('rodzeństwo', undefined, 'k-btn k-btn--s dr-przelacznik')
    rodz.dataset.akcja = 'rodzenstwo'
    // nazwa dostępna zaczyna się od widocznego napisu (WCAG 2.5.3, axe label-content-name-mismatch)
    const mniej = przycisk('A−', 'A−: zmniejsz drzewo')
    mniej.dataset.akcja = 'skala-'
    const wiecej = przycisk('A+', 'A+: powiększ drzewo')
    wiecej.dataset.akcja = 'skala+'
    const skalaTxt = document.createElement('span')
    skalaTxt.className = 'dr-sr'
    skalaTxt.setAttribute('aria-live', 'polite')
    const skalaGrupa = document.createElement('span')
    skalaGrupa.className = 'k-grupa'
    skalaGrupa.append(mniej, wiecej)
    // 25.12: na pełnym ekranie – powrót do poprzedniej osoby w środku i zwinięcie gałęzi z plakietek
    const powrot = przycisk('←', undefined, 'k-btn k-btn--s dr-powrot dr-tylko-pelny')
    powrot.hidden = true
    const zwin = przycisk('', undefined, 'k-btn k-btn--s dr-zwin')
    zwin.hidden = true
    const komunikat = document.createElement('span')
    komunikat.className = 'dr-komunikat'
    komunikat.setAttribute('role', 'status')
    const glowny = przycisk('pełny ekran ⤢', undefined, 'k-btn k-btn--s dr-glowny')
    pasek.append(
        powrot,
        tytul,
        grupa('pokolenia', tylkoPelny, przodkowie.el, potomkowie.el),
        grupa('rodzina', tylkoPelny, rodz, zwin),
        grupa('wielkość drzewa', `${tylkoPelny} dr-grupa-skala`.trim(), skalaGrupa, skalaTxt),
        komunikat,
        glowny,
    )
    fig.insertBefore(pasek, przew)
    // łatka po PK (odbiór 18.11): na karcie osoby „pełny ekran ⤢” w nagłówku części „drzewo” (obok „całe drzewo →”),
    // żeby pasek mieścił się w jednym rzędzie; na pełnym ekranie przycisk („zamknij ✕”) wraca do paska
    const miejscePelnego = wTabeli ? fig.parentElement?.previousElementSibling?.querySelector<HTMLElement>(':scope.ot-nagl > .ot-nagl-prawa') ?? null : null
    if (miejscePelnego) { glowny.classList.add('dr-glowny-w-naglowku'); miejscePelnego.prepend(glowny) }

    // podpis pod drzewem na karcie: klawiatura i lista dla czytnika ekranu (na telefonie lista jest zawsze widoczna)
    let podpis: HTMLElement | null = null
    if (wTabeli) {
        podpis = document.createElement('p')
        podpis.className = 'dr-podpis'
        const lista = przycisk('lista pokoleń dla czytnika ekranu', undefined, 'dr-lista-przycisk')
        lista.setAttribute('aria-expanded', 'false')
        lista.addEventListener('click', () => {
            const otwarta = fig.classList.toggle('dr-lista-otwarta')
            lista.setAttribute('aria-expanded', String(otwarta))
        })
        podpis.append('„↓ 3 pok.” – tyle pokoleń można jeszcze rozwinąć, „+2” – rodzeństwo · najedź na osobę albo linię, żeby zobaczyć, dokąd prowadzi · dwa palce – przybliż · osoba w środku · Tab – na drzewo · strzałki – rodzice, dzieci, rodzeństwo · Enter – karta osoby · ', lista)
        przew.after(podpis)
    }

    let zajety = false
    let rozwiniete: string[] = []
    const naKarcie = () => !!opcje.zmien && wTabeli && !fig.classList.contains('drzewo-pelne')
    const stanPrzyciskow = () => {
        przodkowie.ustaw(Number(fig.dataset.pokolenWstecz ?? 0), fig.dataset.wiecejWstecz === '1', zajety)
        potomkowie.ustaw(Number(fig.dataset.pokolenNaprzod ?? 0), fig.dataset.wiecejNaprzod === '1', zajety)
        const ileR = Number(fig.dataset.rodzenstwo ?? 0)
        const pokazane = fig.dataset.zakres === 'rodzenstwo'
        rodz.hidden = ileR === 0
        const ileZ = rozwiniete.length
        zwin.hidden = ileZ === 0
        zwin.disabled = zajety
        zwin.textContent = `zwiń dołożonych (${ileZ})`
        rodz.parentElement!.hidden = ileR === 0 && ileZ === 0
        rodz.setAttribute('aria-pressed', String(pokazane))
        rodz.title = pokazane ? `ukryj rodzeństwo (${ileR})` : `pokaż rodzeństwo (${ileR})`
        rodz.disabled = zajety
        fig.toggleAttribute('aria-busy', zajety)
    }

    // DRZ-01 (P3, decyzja 17.11): drzewo w tabeli karty osoby ma liczbę pokoleń z adresu. To, co doczytano na pełnym ekranie,
    // jest osobnym oglądaniem – po zamknięciu wraca drzewo z adresu.
    const KLUCZE = ['osoba', 'rozwiniete', 'wstecz', 'naprzod', 'zakres', 'wiecejWstecz', 'wiecejNaprzod', 'rodzenstwo', 'pokolenWstecz', 'pokolenNaprzod'] as const
    // 25.12: zapamiętane przy otwarciu pełnego ekranu (także gałęzie rozwinięte na karcie), dla drzew we wpisach też – na pełnym
    // ekranie można przejść do innej osoby, a strona ma zostać przy swojej.
    const stanDrzewa = () => (podswietl([]), { html: przew.innerHTML, opis: przew.getAttribute('aria-label') ?? '', tekst: fig.querySelector(':scope > .dr-tekst')?.outerHTML ?? null, dane: Object.fromEntries(KLUCZE.map((k) => [k, fig.dataset[k] ?? ''])), rozwiniete })
    let poczatek: ReturnType<typeof stanDrzewa> | null = null
    let zmienione = false
    const przywrocPoczatek = () => {
        if (!poczatek || !zmienione) return
        przew.innerHTML = poczatek.html
        przew.setAttribute('aria-label', poczatek.opis)
        tytul.textContent = poczatek.opis
        const t = fig.querySelector(':scope > .dr-tekst')
        if (t && poczatek.tekst) t.outerHTML = poczatek.tekst
        for (const k of KLUCZE) fig.dataset[k] = poczatek.dane[k]
        rozwiniete = poczatek.rozwiniete
        zmienione = false
        staly = []
        fig.classList.remove('dr-swieci')
        stanPrzyciskow()
        ustawKarty()
    }

    // wielkość samego drzewa (A−/A+ w pasku; A± strony działa niezależnie); na karcie i na pełnym ekranie
    let skala = 1
    try { const z = Number(localStorage.getItem(KLUCZ_SKALI)); if (SKALE.includes(z)) skala = z } catch { /* bez pamięci */ }
    /** wielkość z przycisków; przybliżenie palcami jest chwilowe – po zamknięciu pełnego ekranu wraca ta */
    let wybranaSkala = skala
    const pokazSkale = () => {
        skalaTxt.textContent = `wielkość drzewa ${Math.round(skala * 100)}%`
        mniej.disabled = skala <= SKALE[0]
        wiecej.disabled = skala >= SKALE[SKALE.length - 1]
    }
    const ustawSkale = (s: number, zapisz = true) => {
        skala = wybranaSkala = s
        fig.style.setProperty('--dr-skala', String(s))
        pokazSkale()
        if (zapisz) { try { localStorage.setItem(KLUCZ_SKALI, String(s)) } catch { /* bez pamięci */ } }
        if (wTabeli || fig.classList.contains('drzewo-pelne')) requestAnimationFrame(() => wysrodkuj(przew, true))
    }
    const krokSkali = (d: number) => {
        // po szczypaniu skala bywa między krokami – przycisk przechodzi do najbliższego kroku w swoją stronę
        ustawSkale(d > 0 ? SKALE.find((x) => x > skala + 0.001) ?? SKALE[SKALE.length - 1] : [...SKALE].reverse().find((x) => x < skala - 0.001) ?? SKALE[0])
    }
    ustawSkale(skala, false)
    mniej.addEventListener('click', () => krokSkali(-1))
    wiecej.addEventListener('click', () => krokSkali(1))
    const bezSzczypania = opcje.wlasnaSkala ? () => {} : nasluchujSzczypania(przew, {
        czynne: () => wTabeli || fig.classList.contains('drzewo-pelne'),
        skala: () => skala,
        ustaw: (s) => { skala = s; fig.style.setProperty('--dr-skala', String(s)) },
        koniec: pokazSkale,
    })

    // 5A (scena 4, zasada 5.3): pełny ekran wchodzi wygaszeniem (globals.css), po zamknięciu fokus wraca na przycisk,
    // którym go otwarto
    let otwierajacy: HTMLElement | null = null
    const zamknij = () => {
        if (!fig.classList.contains('drzewo-pelne')) return
        zamknijOkienko(false)
        historia = []
        fig.classList.remove('drzewo-pelne')
        glowny.textContent = 'pełny ekran ⤢'
        if (miejscePelnego) miejscePelnego.prepend(glowny)
        document.body.style.overflow = ''
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
        przywrocPoczatek()
        if (skala !== wybranaSkala) ustawSkale(wybranaSkala, false)
        requestAnimationFrame(() => { wysrodkuj(przew); przywrocFokus(otwierajacy); otwierajacy = null })
    }
    const otworz = () => {
        otwierajacy = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : glowny
        poczatek = stanDrzewa()
        fig.classList.add('drzewo-pelne')
        ustawPowrot()
        glowny.textContent = 'zamknij ✕'
        if (miejscePelnego) pasek.append(glowny)
        document.body.style.overflow = 'hidden'
        pelnyEkran(fig)
        // 25.12: kolumna nazw pokoleń zwinięta przed wyśrodkowaniem – na telefonie zwężała się po nim i osoba uciekała pod kolumnę
        requestAnimationFrame(() => { zwinPokolenia(); wysrodkuj(przew); glowny.focus() })
    }
    const przelacz = () => (fig.classList.contains('drzewo-pelne') ? zamknij() : otworz())
    glowny.addEventListener('click', przelacz)

    const pokazKomunikat = (tekst: string) => {
        komunikat.textContent = tekst
        window.setTimeout(() => { if (komunikat.textContent === tekst) komunikat.textContent = '' }, 3000)
    }

    // nowe drzewo z serwera (krok 1, rodzeństwo, gałąź z plakietki, inna osoba w środku) w miejsce obecnego.
    // kotwica – osoba, przy której kliknięto: zostaje w tym samym miejscu okna; bez niej drzewo staje na osobie w środku
    const kartaOsoby = (id: string) => przew.querySelector<HTMLElement>(`.dr-karta[data-id="${CSS.escape(id)}"]`)
    const wczytaj = async (p: ParametryDrzewa, zm: { osoba?: string; rozwin?: string[]; kotwica?: string } = {}): Promise<boolean> => {
        const osoba = zm.osoba ?? fig.dataset.osoba, rozwin = zm.rozwin ?? rozwiniete
        if (zajety || !osoba) return false
        zajety = true
        stanPrzyciskow()
        let udane = false
        const q = new URLSearchParams({ wstecz: String(p.wstecz), naprzod: String(p.naprzod), zakres: p.zakres, ...(wTabeli ? { tabela: '1' } : {}), ...(rozwin.length ? { rozwin: rozwin.join(',') } : {}) })
        try {
            const r = await fetch(`/api/drzewo/${encodeURIComponent(osoba)}?${q}`, { cache: 'no-store' })
            if (!r.ok) throw new Error(String(r.status))
            const t = document.createElement('template')
            t.innerHTML = await r.text()
            const nowa = t.content.querySelector<HTMLElement>('figure.drzewo')
            const nowyPrzew = nowa?.querySelector(':scope > .dr-przewijanie')
            if (!nowa || !nowyPrzew) throw new Error('brak drzewa')
            const przed = zm.kotwica ? kartaOsoby(zm.kotwica)?.getBoundingClientRect() : undefined
            const byly = new Set(karty().map((k) => k.dataset.id))
            przew.replaceChildren(...nowyPrzew.childNodes)
            podswietl(staly = staly.filter((x) => przew.querySelector(`path[data-linia="${CSS.escape(x)}"]`)))
            const tekst = nowa.querySelector(':scope > .dr-tekst')
            if (tekst) fig.querySelector(':scope > .dr-tekst')?.replaceWith(tekst)
            for (const k of KLUCZE) fig.dataset[k] = nowa.dataset[k] ?? ''
            const opis = nowyPrzew.getAttribute('aria-label') ?? 'drzewo'
            przew.setAttribute('aria-label', opis)
            tytul.textContent = opis
            rozwiniete = rozwin
            zmienione = true
            udane = true
            ustawKarty()
            const po = zm.kotwica && przed ? kartaOsoby(zm.kotwica) : null
            if (po && przed) {
                const teraz = po.getBoundingClientRect()
                przew.scrollLeft += teraz.left - przed.left
                przew.scrollTop += teraz.top - przed.top
                pokazNowe(po, karty().filter((k) => !byly.has(k.dataset.id)))
            } else requestAnimationFrame(() => wysrodkuj(przew, true))
        } catch {
            pokazKomunikat('nie udało się wczytać – spróbuj jeszcze raz')
        }
        zajety = false
        stanPrzyciskow()
        return udane
    }
    /** po rozwinięciu gałęzi: gdy żadnej nowej karty nie widać, okno dojeżdża do najbliższej */
    const pokazNowe = (przy: HTMLElement, nowe: HTMLElement[]) => {
        if (!nowe.length) return
        const okno = przew.getBoundingClientRect(), a = przy.getBoundingClientRect()
        const lewa = okno.left + (przew.querySelector('.dr-pokol')?.getBoundingClientRect().width ?? 0)
        const wOknie = (r: DOMRect) => r.left >= lewa && r.right <= okno.right && r.top >= okno.top && r.bottom <= okno.bottom
        const rr = nowe.map((k) => k.getBoundingClientRect())
        if (rr.some(wOknie)) return
        const odl = (r: DOMRect) => Math.hypot(r.left - a.left, r.top - a.top)
        const cel = rr.sort((x, y) => odl(x) - odl(y))[0]
        const dx = cel.left < lewa ? cel.left - lewa - 12 : cel.right > okno.right ? cel.right - okno.right + 12 : 0
        const dy = cel.top < okno.top ? cel.top - okno.top - 12 : cel.bottom > okno.bottom ? cel.bottom - okno.bottom + 12 : 0
        przewinO(przew, { left: dx, top: dy })
    }
    const rozwinGalaz = async (t: string) => {
        const id = t.slice(2), okienko = !!okno
        if (await wczytaj(biezace(), { rozwin: [...rozwiniete.filter((x) => x !== t), t], kotwica: id }) && !okienko) kartaOsoby(id)?.focus({ preventScroll: true })
    }
    zwin.addEventListener('click', () => { void wczytaj(biezace(), { rozwin: [], kotwica: fig.dataset.osoba }).then((ok) => { if (ok) kartaOsoby(fig.dataset.osoba ?? '')?.focus({ preventScroll: true }) }) })

    // ---------- pełny ekran: okienko osoby i inna osoba w środku (życzenie właściciela 25.12) ----------
    let historia: { id: string; nazwa: string; rozwin: string[] }[] = []
    const ustawPowrot = () => {
        const o = historia.at(-1)
        powrot.hidden = !o
        const opis = o ? `wróć do drzewa: ${o.nazwa}` : 'wróć'
        powrot.title = opis
        powrot.setAttribute('aria-label', opis)
    }
    const nazwaKarty = (id: string) => kartaOsoby(id)?.querySelector('.dr-imie')?.textContent ?? ''
    const doSrodka = async (id: string) => {
        const byla = { id: fig.dataset.osoba ?? '', nazwa: nazwaKarty(fig.dataset.osoba ?? ''), rozwin: rozwiniete }
        if (!(await wczytaj(biezace(), { osoba: id, rozwin: [] }))) return
        historia.push(byla)
        ustawPowrot()
        pokazOkienko(id)
    }
    powrot.addEventListener('click', () => {
        const o = historia.at(-1)
        if (!o) return
        void wczytaj(biezace(), { osoba: o.id, rozwin: o.rozwin }).then((ok) => {
            if (!ok) return
            historia.pop()
            ustawPowrot()
            zamknijOkienko(false)
            ;(powrot.hidden ? kartaOsoby(o.id) : powrot)?.focus({ preventScroll: true })
        })
    })

    // ---------- podświetlenie linii (życzenie właściciela 25.12: „nie wiadomo, która dokąd prowadzi”) ----------
    // osoba: linia do rodziców i linie jej rodzin; linia albo ⚭: jedna rodzina – jej kreska grubsza, reszta przygaszona, karty obwiedzione
    let staly: string[] = []
    const podswietl = (f: string[]) => {
        przew.querySelectorAll('.dr-sw').forEach((k) => k.classList.remove('dr-sw'))
        fig.classList.toggle('dr-swieci', f.length > 0)
        if (!f.length) return
        for (const k of przew.querySelectorAll<HTMLElement | SVGElement>('[data-linia]')) if (f.includes(k.dataset.linia!) && !k.classList.contains('dr-traf')) k.classList.add('dr-sw')
        for (const k of karty()) if ((k.dataset.linie ?? '').split(' ').some((x) => f.includes(x))) k.classList.add('dr-sw')
    }
    /** rodziny z linią na tym drzewie dla wskazanego miejsca; null – puste miejsce */
    const rodzinyPod = (e: EventTarget | null): string[] | null => {
        const c = e instanceof Element ? e.closest<HTMLElement | SVGElement>('.dr-karta[data-id], [data-linia]') : null
        if (!c) return null
        const f = c.dataset.linia ? [c.dataset.linia] : (c.dataset.linie ?? '').split(' ').filter(Boolean)
        return f.filter((x) => przew.querySelector(`path.dr-zejscie[data-linia="${CSS.escape(x)}"]`)) // para bez dzieci na drzewie nie ma czego pokazywać
    }
    // z małą zwłoką – przejazd myszą przez drzewo nie miga
    let zwloka = 0
    const zaChwile = (f: () => string[]) => { window.clearTimeout(zwloka); zwloka = window.setTimeout(() => podswietl(f()), 120) }
    const naNajazd = (e: PointerEvent) => { if (e.pointerType === 'mouse' && !start) zaChwile(() => rodzinyPod(e.target) ?? staly) }
    const naZjazd = (e: PointerEvent) => { if (e.pointerType === 'mouse') zaChwile(() => staly) }
    /** dotknięcie albo kliknięcie zostawia podświetlenie; w puste miejsce – gasi */
    const naWskazanieDrzewa = (e: MouseEvent) => {
        const c = e.target as Element
        window.clearTimeout(zwloka)
        if (!przew.contains(c) || c.closest('.dr-pl')) return
        staly = rodzinyPod(e.target) ?? []
        podswietl(staly)
    }

    let okno: HTMLElement | null = null
    const zamknijOkienko = (fokus: boolean) => {
        if (!okno) return
        const id = okno.dataset.osobaOkna ?? ''
        okno.remove()
        okno = null
        przew.querySelector('.dr-wybrana')?.classList.remove('dr-wybrana')
        podswietl(staly = [])
        if (fokus) kartaOsoby(id)?.focus({ preventScroll: true })
    }
    /** Okienko pod drzewem: kto to jest, z kim jest połączony i co można z nim zrobić. */
    const pokazOkienko = (id: string) => {
        const k = kartaOsoby(id)
        if (!k) { zamknijOkienko(false); return }
        zamknijOkienko(false)
        const nazwa = nazwaKarty(id)
        const o = document.createElement('section')
        o.className = 'dr-okienko'
        o.dataset.osobaOkna = id
        o.setAttribute('aria-label', `wybrana osoba: ${nazwa}`)
        const nagl = document.createElement('p')
        nagl.className = 'dr-okienko-nagl'
        const b = document.createElement('b')
        b.textContent = nazwa
        nagl.append(b, ` ${k.querySelector('.dr-lata')?.textContent ?? ''}`)
        const x = przycisk('×', 'zamknij okienko osoby', 'dr-okienko-x')
        x.addEventListener('click', () => zamknijOkienko(true))
        const opis = document.createElement('p')
        opis.className = 'dr-okienko-opis'
        opis.textContent = k.dataset.krewni || 'bez krewnych w drzewie'
        const akcje = document.createElement('div')
        akcje.className = 'dr-okienko-akcje'
        if (id !== fig.dataset.osoba) {
            const s = przycisk('ustaw w środku', undefined, 'k-btn k-btn--s dr-okienko-srodek')
            s.addEventListener('click', () => { void doSrodka(id) })
            akcje.append(s)
        }
        // te same rozwinięcia co plakietki przy karcie – tu słowami i z dużym polem dotyku
        for (const pl of przew.querySelectorAll<HTMLElement>('.dr-pl[data-rozwin]')) {
            const t = pl.dataset.rozwin!
            if (t.slice(2) !== id) continue
            const napis = t[0] === 'd' ? 'dzieci' : t[0] === 'g' ? 'rodzice' : 'rodzeństwo'
            const p = przycisk(`${napis} ${pl.textContent}`, undefined, 'k-btn k-btn--s dr-okienko-rozwin')
            p.title = pl.title
            p.addEventListener('click', () => { void rozwinGalaz(t).then(() => pokazOkienko(id)) })
            akcje.append(p)
        }
        const a = document.createElement('a')
        a.className = 'k-btn k-btn--s'
        a.href = `/osoby/${encodeURIComponent(id)}`
        a.textContent = 'karta osoby →'
        a.addEventListener('click', (e) => {
            if (!opcje.otworz || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
            e.preventDefault()
            zamknij()
            opcje.otworz(a.getAttribute('href')!)
        })
        akcje.append(a)
        o.append(nagl, x, opis, akcje)
        fig.append(o)
        okno = o
        k.classList.add('dr-wybrana')
        podswietl(staly = rodzinyPod(k) ?? [])
        requestAnimationFrame(() => { if (k.isConnected) pokazKarte(k) })
        ;(akcje.querySelector<HTMLElement>('button, a'))?.focus({ preventScroll: true })
    }

    const biezace = (): ParametryDrzewa => ({
        wstecz: Number(fig.dataset.wstecz ?? DOMYSLNE_WSTECZ),
        naprzod: Number(fig.dataset.naprzod ?? DOMYSLNE_NAPRZOD),
        zakres: fig.dataset.zakres === 'rodzenstwo' ? 'rodzenstwo' : 'malzonkowie',
    })
    const akcja = (nazwa: string) => {
        if (zajety) return
        const pokW = Number(fig.dataset.pokolenWstecz ?? 0), pokN = Number(fig.dataset.pokolenNaprzod ?? 0)
        const p = biezace()
        if (nazwa === 'wstecz+' || nazwa === 'wstecz-') p.wstecz = krokPokolen(pokW, nazwa === 'wstecz+' ? 1 : -1)
        else if (nazwa === 'naprzod+' || nazwa === 'naprzod-') p.naprzod = krokPokolen(pokN, nazwa === 'naprzod+' ? 1 : -1)
        else p.zakres = p.zakres === 'rodzenstwo' ? 'malzonkowie' : 'rodzenstwo'
        if (naKarcie()) {
            fokusPo = { figura: fig.id, akcja: nazwa, czas: Date.now() }
            zajety = true
            stanPrzyciskow()
            opcje.zmien!(p)
            // gdyby adres się nie zmienił (błąd sieci) – przyciski nie mogą zostać zablokowane
            window.setTimeout(() => { if (fig.isConnected && zajety) { zajety = false; stanPrzyciskow() } }, 6000)
        } else void wczytaj(p)
    }
    for (const b of [przodkowie.mniej, przodkowie.wiecej, potomkowie.mniej, potomkowie.wiecej, rodz]) b.addEventListener('click', () => akcja(b.dataset.akcja!))
    stanPrzyciskow()
    if (fokusPo && fokusPo.figura === fig.id && Date.now() - fokusPo.czas < 8000) {
        const szukaj = (a: string) => pasek.querySelector<HTMLButtonElement>(`button[data-akcja="${a}"]:not(:disabled)`)
        const cel = szukaj(fokusPo.akcja) ?? (ZAPASOWE[fokusPo.akcja] ? szukaj(ZAPASOWE[fokusPo.akcja]) : null)
        cel?.focus()
        fokusPo = null
    }

    // VIEW-06: Tab wchodzi na drzewo jednym przystankiem (osoba w środku), dalej strzałki; Enter otwiera kartę osoby
    const karty = () => [...przew.querySelectorAll<HTMLElement>('.dr-karta[data-id]')]
    const aktywna = (el: HTMLElement | null) => { for (const k of karty()) k.tabIndex = k === el ? 0 : -1 }
    function ustawKarty() { aktywna(przew.querySelector<HTMLElement>('.dr-glowna')) }
    const opisKart = (): KartaNaw[] => karty().map((el) => ({
        id: el.dataset.id!, rzad: Number(el.dataset.rzad), x: Number(el.dataset.x),
        rodzice: (el.dataset.rodzice ?? '').split(' ').filter(Boolean), rodzina: el.dataset.rodzina ?? '', partner: el.dataset.partner ?? '',
    }))
    const pokazKarte = (el: HTMLElement) => {
        const a = el.getBoundingClientRect(), b = przew.getBoundingClientRect()
        const etykieta = przew.querySelector('.dr-pokol')?.getBoundingClientRect().width ?? 0
        const lewa = b.left + etykieta + 8
        if (a.left < lewa) przew.scrollLeft -= lewa - a.left
        else if (a.right > b.right - 8) przew.scrollLeft += a.right - (b.right - 8)
        if (a.top < b.top + 8) przew.scrollTop -= b.top + 8 - a.top
        else if (a.bottom > b.bottom - 8) przew.scrollTop += a.bottom - (b.bottom - 8)
    }
    const naStrzalke = (e: KeyboardEvent) => {
        // osoba w środku nie jest odnośnikiem – na pełnym ekranie Enter i tak otwiera jej okienko
        if (e.key === 'Enter' && fig.classList.contains('drzewo-pelne') && (e.target as Element).matches('.dr-glowna')) { e.preventDefault(); pokazOkienko((e.target as HTMLElement).dataset.id!); return }
        if (!STRZALKI.includes(e.key) || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
        const z = (e.target as Element).closest<HTMLElement>('.dr-karta[data-id]')
        if (!z) return
        const cel = nastepnaKarta(opisKart(), z.dataset.id!, e.key as KlawiszStrzalki)
        const el = cel && karty().find((k) => k.dataset.id === cel.id)
        if (!el) return
        e.preventDefault()
        aktywna(el)
        el.focus({ preventScroll: true })
        pokazKarte(el)
    }
    const naFokus = (e: FocusEvent) => {
        const z = (e.target as Element).closest<HTMLElement>('.dr-karta[data-id]')
        if (z && z.tabIndex !== 0) aktywna(z)
        if (z?.matches(':focus-visible')) podswietl(rodzinyPod(z) ?? staly)
    }
    // PK: klik albo Enter na osobie – karta osoby z przejściem strony (z Ctrl/⌘/Shift/środkowym przyciskiem – jak zwykły odnośnik)
    const naKlik = (e: MouseEvent) => {
        const pl = (e.target as Element).closest<HTMLElement>('.dr-pl[data-rozwin]')
        if (pl && !e.defaultPrevented) { e.preventDefault(); void rozwinGalaz(pl.dataset.rozwin!).then(() => { if (okno) pokazOkienko(okno.dataset.osobaOkna!) }); return }
        // na pełnym ekranie osoba otwiera okienko, nie swoją stronę
        if (fig.classList.contains('drzewo-pelne') && !e.defaultPrevented && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
            const k = (e.target as Element).closest<HTMLElement>('.dr-karta[data-id]')
            if (k) { e.preventDefault(); pokazOkienko(k.dataset.id!); return }
        }
        if (!opcje.otworz || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
        const a = (e.target as Element).closest<HTMLAnchorElement>('a.dr-karta[href]')
        if (!a || !przew.contains(a)) return
        e.preventDefault()
        opcje.otworz(a.getAttribute('href')!)
    }
    przew.addEventListener('keydown', naStrzalke)
    przew.addEventListener('focusin', naFokus)
    przew.addEventListener('click', naKlik)
    przew.addEventListener('pointerover', naNajazd)
    przew.addEventListener('pointerleave', naZjazd)
    // w fazie przechwytywania: całe drzewo zatrzymuje kliknięcie karty (otwiera ją w panelu)
    fig.addEventListener('click', naWskazanieDrzewa, true)
    ustawKarty()

    const klawisz = (e: KeyboardEvent) => {
        if (!fig.classList.contains('drzewo-pelne')) return
        if (e.key === 'Escape') { if (okno) zamknijOkienko(true); else zamknij() }
        else if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === '+' || e.key === '=')) krokSkali(1)
        else if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === '-' || e.key === '_')) krokSkali(-1)
    }
    const zmianaFs = () => { if (!document.fullscreenElement && fig.classList.contains('drzewo-pelne')) zamknij() }
    document.addEventListener('keydown', klawisz)
    document.addEventListener('fullscreenchange', zmianaFs)
    // przesuwanie myszą (poza kartami-odnośnikami)
    let start: { x: number; y: number; l: number; t: number } | null = null
    const dol = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse' || e.button !== 0 || (e.target as Element).closest('a, button')) return
        start = { x: e.clientX, y: e.clientY, l: przew.scrollLeft, t: przew.scrollTop }
        przew.classList.add('ciagnie')
    }
    const ruch = (e: PointerEvent) => { if (!start) return; przew.scrollLeft = start.l - (e.clientX - start.x); przew.scrollTop = start.t - (e.clientY - start.y) }
    const gora = () => { start = null; przew.classList.remove('ciagnie') }
    przew.addEventListener('pointerdown', dol)
    window.addEventListener('pointermove', ruch)
    window.addEventListener('pointerup', gora)
    // łatka po PK (odbiór 18.11): kolumna nazw pokoleń zwija się do skrótu (↑2 / • / ↓1), gdy pełna zajęłaby ponad
    // PROG_POKOLEN szerokości okna drzewa; pełna szerokość stała na ekranie (164 px × A±), nie rośnie z przybliżeniem
    const zwinPokolenia = () => {
        const fs = Number.parseFloat(getComputedStyle(fig).getPropertyValue('--font-scale')) || 1
        fig.classList.toggle('dr-pokolenia-waskie', przew.clientWidth > 0 && SZER_POKOLEN * fs > PROG_POKOLEN * przew.clientWidth)
    }
    zwinPokolenia()
    const obserwator = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(zwinPokolenia)
    obserwator?.observe(przew)
    wysrodkuj(przew)
    document.fonts?.ready.then(() => wysrodkuj(przew)).catch(() => {})
    return () => {
        obserwator?.disconnect()
        bezSzczypania()
        fig.classList.remove('dr-pokolenia-waskie')
        document.removeEventListener('keydown', klawisz)
        document.removeEventListener('fullscreenchange', zmianaFs)
        window.removeEventListener('pointermove', ruch)
        window.removeEventListener('pointerup', gora)
        przew.removeEventListener('pointerdown', dol)
        przew.removeEventListener('keydown', naStrzalke)
        przew.removeEventListener('focusin', naFokus)
        przew.removeEventListener('click', naKlik)
        przew.removeEventListener('pointerover', naNajazd)
        przew.removeEventListener('pointerleave', naZjazd)
        fig.removeEventListener('click', naWskazanieDrzewa, true)
        window.clearTimeout(zwloka)
        fig.classList.remove('dr-swieci')
        okno?.remove()
        pasek.remove()
        glowny.remove()
        podpis?.remove()
        delete fig.dataset.drzewoGotowe
        document.body.style.overflow = ''
    }
}

export default function DrzewaLinie() {
    React.useEffect(() => {
        // drzewa z własną obsługą (karta osoby – DrzewoKarty) pomijamy
        const sprzatanie = [...document.querySelectorAll<HTMLElement>('figure.drzewo')].filter((f) => !f.closest('[data-drzewo-wlasne]')).map((f) => przygotuj(f))
        return () => sprzatanie.forEach((f) => f())
    }, [])
    return null
}
