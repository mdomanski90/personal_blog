'use client'
// Warsztat (25.12, decyzja 3B): jeden pasek w każdym edytorze – powrót, tytuł, cofnij/ponów, stan, „zapisz”, „więcej”.
// Szkic zapisuje się sam; czytelnik widzi zmiany po „zapisz”. Okno „porównaj” – gdy to samo pole zmieniła inna osoba.
import * as React from 'react'
import { Ellipsis, Redo2, Undo2 } from 'lucide-react'
import type { StanEdycji } from '@/lib/panel/edycja'
import type { Roznica, Sciezka } from '@/lib/panel/scal'
import { Okno } from '../panel/okno'

const godzina = (iso: string | null) => {
    if (!iso) return ''
    const d = new Date(iso), g = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })
    return d.toDateString() === new Date().toDateString() ? g : `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')}, ${g}`
}

type Edycja = {
    stan: StanEdycji; cofnij: boolean; ponow: boolean; szkic: string | null; zapisano: string | null; komunikat: string; blad: string; roznice: Roznica[]
    cofnijZmiane: () => void; ponowZmiane: () => void; zapisz: () => Promise<boolean>; porzuc: () => Promise<void>; rozstrzygnij: (w: ('moje' | 'ich')[]) => void
    porownanie: boolean; ustawPorownanie: (b: boolean) => void
}

function Stan({ e, pusty }: { e: Edycja; pusty?: string }) {
    const [klasa, glowne, reszta] = ({
        wczytuje: ['', 'wczytuję…', ''], blad: ['pn-kropka-blad', 'nie wczytano', ''],
        zapisane: [pusty && !e.zapisano ? '' : 'pn-kropka-ok', '', e.zapisano ? `zapisane ${godzina(e.zapisano)}` : pusty ?? 'zapisane'],
        zmiany: ['pn-kropka-ostrz', 'niezapisane zmiany', e.szkic ? `szkic ${godzina(e.szkic)}` : ''],
        zapisuje: ['pn-kropka-ostrz', 'zapisuję…', ''],
        offline: ['pn-kropka-blad', 'brak połączenia', 'zmiany czekają w tym oknie'],
        konflikt: ['pn-kropka-blad', 'ktoś zapisał w międzyczasie', ''],
    } satisfies Record<StanEdycji, [string, string, string]>)[e.stan]
    return <span className="pn-stan-edycji" role="status"><span className={`pn-kropka ${klasa}`} aria-hidden="true" />{glowne && <b>{glowne}</b>}{reszta && <span className={glowne ? 'pn-tylko-szeroki' : ''}>{glowne ? `· ${reszta}` : reszta}</span>}</span>
}

function Wiecej({ children }: { children: React.ReactNode }) {
    const ref = React.useRef<HTMLDetailsElement>(null)
    React.useEffect(() => {
        const zamknij = (ev: Event) => {
            const d = ref.current
            if (!d?.open) return
            if (ev instanceof KeyboardEvent) { if (ev.key === 'Escape') { d.open = false; d.querySelector('summary')?.focus() } }
            else if (!d.contains(ev.target as Node)) d.open = false
        }
        document.addEventListener('pointerdown', zamknij); document.addEventListener('keydown', zamknij)
        return () => { document.removeEventListener('pointerdown', zamknij); document.removeEventListener('keydown', zamknij) }
    }, [])
    return (
        <details ref={ref} className="pn-wiecej">
            <summary className="pn-btn" aria-label="więcej"><Ellipsis aria-hidden /></summary>
            <div className="pn-wiecej-menu" onClick={(ev) => { if ((ev.target as HTMLElement).closest('a,button') && ref.current) ref.current.open = false }}>{children}</div>
        </details>
    )
}

export default function PasekEdytora({ e, tytul, podtytul, wstecz, zapiszTekst = 'zapisz', pusty, wiecej, etykieta, wartosc }: {
    e: Edycja; tytul: string; podtytul: React.ReactNode; wstecz: { href: string; nazwa: string }; zapiszTekst?: string
    /** nowa pozycja: co napisać zamiast „zapisane”, dopóki nic nie wpisano */
    pusty?: string
    /** odnośniki i przyciski w menu „więcej” */
    wiecej?: React.ReactNode
    /** nazwa pola i czytelna wartość w oknie „porównaj” */
    etykieta: (s: Sciezka) => string
    wartosc?: (w: unknown, s: Sciezka) => string
}) {
    const konflikt = e.roznice.length > 0
    const czynny = konflikt || e.stan === 'zmiany' || e.stan === 'offline'
    return (
        <>
            <header className="pn-pasek-edytora">
                <a className="pn-btn pn-btn-maly pn-pasek-wstecz" href={wstecz.href}>← {wstecz.nazwa}</a>
                <div className="pn-pasek-tytul"><h1>{tytul}</h1><span className="pn-maly">{podtytul}</span></div>
                <span className="pn-para-btn">
                    <button type="button" className="pn-btn" aria-label="cofnij" title="cofnij (Ctrl+Z)" disabled={!e.cofnij} onClick={e.cofnijZmiane}><Undo2 aria-hidden /></button>
                    <button type="button" className="pn-btn" aria-label="ponów" title="ponów (Ctrl+Shift+Z)" disabled={!e.ponow} onClick={e.ponowZmiane}><Redo2 aria-hidden /></button>
                </span>
                <Stan e={e} pusty={pusty} />
                <button type="button" className="pn-btn pn-btn-gl" disabled={!czynny} title={konflikt ? undefined : 'zapisz (Ctrl+S)'} onClick={() => void e.zapisz()}>{konflikt ? 'porównaj' : e.stan === 'zapisane' && !pusty ? 'zapisane' : zapiszTekst}</button>
                <Wiecej>{wiecej}{!konflikt && czynny && <button type="button" onClick={() => { if (confirm('Porzucić niezapisane zmiany i wrócić do tego, co widzi czytelnik? Możesz to jeszcze cofnąć strzałką „cofnij”.')) void e.porzuc() }}>porzuć niezapisane zmiany</button>}</Wiecej>
            </header>
            {e.blad && e.stan !== 'blad' && <div className="pn-pasek-kom" role="alert">Nie zapisano: {e.blad.replace(/[^.!?]$/, '$&.')} Zmiany zostają w szkicu.</div>}
            {!e.blad && e.komunikat && <div className="pn-pasek-kom" role="status">{e.komunikat}</div>}
            {konflikt && <Porownanie otwarte={e.porownanie} roznice={e.roznice} etykieta={etykieta} wartosc={wartosc} onZamknij={() => e.ustawPorownanie(false)} wybierz={(w) => { e.rozstrzygnij(w); e.ustawPorownanie(false) }} />}
        </>
    )
}

const domyslnie = (w: unknown): string => (w === undefined || w === null || w === '' ? '(puste)' : typeof w === 'string' ? w : typeof w === 'number' || typeof w === 'boolean' ? String(w) : Array.isArray(w) && w.every((x) => typeof x === 'string') ? w.join(', ') : JSON.stringify(w, null, 1))

function Porownanie({ otwarte, roznice, etykieta, wartosc, onZamknij, wybierz }: { otwarte: boolean; roznice: Roznica[]; etykieta: (s: Sciezka) => string; wartosc?: (w: unknown, s: Sciezka) => string; onZamknij: () => void; wybierz: (w: ('moje' | 'ich')[]) => void }) {
    const [wybory, ustaw] = React.useState<Record<string, 'moje' | 'ich'>>({})
    const id = React.useId()
    const klucz = (r: Roznica) => r.sciezka.join('/')
    const pokaz = (w: unknown, r: Roznica) => (w === undefined ? '(usunięte)' : wartosc?.(w, r.sciezka) ?? domyslnie(w))
    return (
        <Okno otwarte={otwarte} tytul="porównaj zmiany" onZamknij={onZamknij} stopka={<>
            <button type="button" className="pn-btn" onClick={onZamknij}>później</button>
            <button type="button" className="pn-btn pn-btn-gl" onClick={() => wybierz(roznice.map((r) => wybory[klucz(r)] ?? 'moje'))}>użyj wybranych</button>
        </>}>
            <p className="pn-bez-marginesu">Te pola mają dwie różne wersje: Twoją i zapisaną w międzyczasie. Przy każdym wybierz jedną. Pozostałe zmiany są już połączone, a czytelnik zobaczy całość dopiero po „zapisz”.</p>
            {roznice.map((r) => (
                <fieldset key={klucz(r)} className="pn-porownanie">
                    <legend>{etykieta(r.sciezka)}</legend>
                    {(['moje', 'ich'] as const).map((k) => (
                        <label key={k}><input type="radio" name={`${id}-${klucz(r)}`} checked={(wybory[klucz(r)] ?? 'moje') === k} onChange={() => ustaw((w) => ({ ...w, [klucz(r)]: k }))} />
                            <span><b>{k === 'moje' ? 'moja wersja' : 'wersja zapisana'}</b><span className="pn-porownanie-tekst">{pokaz(r[k], r)}</span></span></label>
                    ))}
                </fieldset>
            ))}
        </Okno>
    )
}
