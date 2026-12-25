'use client'
// Warsztat (25.12, decyzje 1–3): materiał na jednym ekranie – z lewej skan i strony, z prawej pięć zakładek. Jeden pasek, jeden szkic,
// jeden zapis całości (/api/keystatic/materialy/<id>/warsztat).
import * as React from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { formatujEdtf, czyPoprawnaEdtf } from '@/lib/edtf'
import { RODZAJE_MATERIALOW } from '@/lib/materialy'
import { brakiPraw, calaStrona, ETYKIETY_POL, NOWY_PLIK, tekstStrony, type EdytowanyMaterial, type ObjasnienieEdycji, type PolaMaterialu, type StronaEdycji, type WersjeMaterialu } from '@/lib/panel/material-model'
import type { Sciezka } from '@/lib/panel/scal'
import type { UzycieMaterialu } from '@/lib/panel/uzyty-w'
import { opisOsoby, type OsobaDoWyboru } from '@/lib/panel/wybor-osob'
import PasekEdytora from '../../../wspolne/PasekEdytora'
import { szkicNaSerwerze, useEdycja } from '../../../wspolne/useEdycja'
import Skan, { wyslijPliki, type Obszar } from './Skan'
import { autorOpracowania, noweId, ZakladkaDane, ZakladkaObjasnienia, ZakladkaPowiazania, ZakladkaPrawa, ZakladkaTekst, type Cel, type Zmien } from './Zakladki'

const ZAKLADKI = [['dane', 'dane'], ['tekst', 'tekst'], ['objasnienia', 'objaśnienia'], ['powiazania', 'powiązania'], ['prawa', 'źródło i prawa']] as const
type Zakladka = (typeof ZAKLADKI)[number][0]
type Kontekst = { nr: string | null; opracowal: string; cele: Cel[]; uzycia: UzycieMaterialu[]; podstawy: Record<string, { slug: string; tytul: string; element: string }[]> }
type Odpowiedz = { dane: EdytowanyMaterial; wersja: WersjeMaterialu; zapisano: string | null } & Kontekst
const WIDOCZNOSC: Record<string, string> = { publiczne: 'publiczny', bliscy: 'dla bliskich', ja: 'tylko ja' }

/** Lata życia przy osobach w podpowiedziach – z listy osób dostępnych dla tego konta. */
export function useCele(cele: Cel[] | undefined): Cel[] {
    const [osoby, ustaw] = React.useState<Map<string, OsobaDoWyboru>>(new Map())
    React.useEffect(() => {
        fetch('/api/keystatic/osoby?wybor=1', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])).then((l: OsobaDoWyboru[]) => ustaw(new Map(l.map((o) => [o.id, o])))).catch(() => {})
    }, [])
    return React.useMemo(() => (cele ?? []).map((c) => { const o = c.rodzaj === 'osoba' ? osoby.get(c.id) : undefined; return o ? { ...c, dopisek: opisOsoby(o), ...(o.nr ? { nr: o.nr } : {}) } : c }), [cele, osoby])
}

function useZakladka(): [Zakladka, (z: Zakladka) => void] {
    const q = useSearchParams(), sciezka = usePathname()
    const z = q?.get('z') ?? ''
    const zakl = ZAKLADKI.some(([k]) => k === z) ? (z as Zakladka) : 'dane'
    return [zakl, (n) => { const p = new URLSearchParams(q?.toString()); if (n === 'dane') p.delete('z'); else p.set('z', n); window.history.replaceState(null, '', `${sciezka}${p.size ? `?${p}` : ''}`) }]
}

export function etykietaMaterialu(s: Sciezka, d: EdytowanyMaterial | null, b: EdytowanyMaterial | null): string {
    if (s[0] === 'pola') return ETYKIETY_POL[s[1] as keyof PolaMaterialu] ?? s[1]
    if (s[0] === 'tresc') return 'opis'
    if (s[0] === 'strony') return s[1] ? `strona skanu – podpis` : 'strony skanu'
    if (s[0] === 'plik') return 'plik PDF, nagranie albo film'
    if (s[0] === 'objasnienia' && s[1]) {
        const id = s[1].slice(1), o = d?.objasnienia.find((x) => x.id === id) ?? b?.objasnienia.find((x) => x.id === id), nr = (d?.strony ?? []).findIndex((x) => x.id === o?.strona) + 1
        return [o && calaStrona(o) ? (o.rodzaj === 'odczyt' ? 'odczyt' : 'tłumaczenie') : 'objaśnienie', nr ? `strona ${nr}` : '', s[2] && s[2] !== 'tekst' ? s[2] : ''].filter(Boolean).join(', ')
    }
    return s.join(' – ')
}

export default function Warsztat({ id }: { id: string }) {
    const [kontekst, ustawKontekst] = React.useState<Kontekst | null>(null)
    const api = `/api/keystatic/materialy/${id}`
    const e = useEdycja<EdytowanyMaterial, WersjeMaterialu>(() => ({
        wczytaj: async () => {
            const r = await fetch(`${api}/warsztat`, { cache: 'no-store' }).catch(() => null)
            const j = (r ? await r.json().catch(() => null) : null) as (Odpowiedz & { blad?: string }) | null
            if (!r?.ok || !j) return { ok: false, blad: j?.blad ?? (r?.status === 401 ? 'Brak dostępu – odśwież stronę.' : 'Nie udało się wczytać materiału.') }
            const { dane, wersja, zapisano, ...k } = j
            ustawKontekst(k)
            return { ok: true, dane, wersja, zapisano }
        },
        zapisz: async (dane, _baza, wersja) => {
            const r = await fetch(`${api}/warsztat`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dane, wersja }) }).catch(() => null)
            const j = (r ? await r.json().catch(() => null) : null) as (Odpowiedz & { blad?: string }) | null
            if (!r?.ok || !j) return { ok: false, konflikt: r?.status === 409, blad: j?.blad ?? (r ? `błąd serwera (${r.status}).` : 'brak połączenia z serwerem.') }
            return { ok: true, dane: j.dane, wersja: j.wersja }
        },
        szkic: szkicNaSerwerze('material', id),
    }))
    const cele = useCele(kontekst?.cele)
    const [nrStrony, ustawStrone] = React.useState(0)
    const [wybrane, ustawWybrane] = React.useState<string | null>(null)
    const [zakl, ustawZakl] = useZakladka()
    const [wysylanie, ustawWysylanie] = React.useState('')
    const [kom, ustawKom] = React.useState('')
    const zmien: Zmien = e.zmien
    const d = e.dane

    // zaznaczenia na bieżącej stronie: z góry na dół, w wierszu od lewej
    const strona = d ? Math.max(0, Math.min(nrStrony, d.strony.length - 1)) : 0
    const plik = d?.strony[strona]?.id
    const naStronie = React.useMemo(() => (d?.objasnienia ?? []).filter((o) => o.strona === plik && !calaStrona(o)).sort((a, b) => (Math.abs(a.y - b.y) < Math.min(a.h, b.h) / 2 ? a.x - b.x : a.y - b.y)), [d?.objasnienia, plik])
    if (!d || !kontekst) return e.blad ? <div className="pn-kom" role="alert">{e.blad}</div> : <p className="pn-szary" role="status">wczytuję…</p>

    const zmienStrone = (i: number) => { ustawStrone(i); ustawWybrane(null) }
    const dodajPliki = async (pliki: File[]) => {
        ustawKom('')
        const w = await wyslijPliki(`${api}/strony?szkic=1`, pliki, ustawWysylanie)
        ustawWysylanie('')
        if (w.blad) ustawKom(w.blad)
        if (w.strony.length || w.plik) zmien((x) => ({ ...x, strony: [...x.strony, ...w.strony.map((s) => ({ id: s }))], ...(w.plik ? { plik: `${NOWY_PLIK}${w.plik}` } : {}) }))
    }
    const dodajObszar = (g: Obszar) => {
        if (!plik) return
        const poprz = naStronie.at(-1)
        const o: ObjasnienieEdycji = { id: noweId(), strona: plik, ...g, rodzaj: poprz?.rodzaj ?? 'odczyt', tekst: '', ...(poprz?.jezyki?.length ? { jezyki: poprz.jezyki } : {}), powiazania: [], opracowal: autorOpracowania(kontekst.opracowal), widocznosc: 'publiczne' }
        zmien((x) => ({ ...x, objasnienia: [...x.objasnienia, o] })); ustawWybrane(o.id)
    }
    const zmienObszar = (oid: string, g: Obszar) => zmien((x) => ({ ...x, objasnienia: x.objasnienia.map((o) => { if (o.id !== oid) return o; const { ksztalt: _k, ...bez } = o; return { ...bez, ...g } }) }), `obszar-${oid}`)
    const zmienStrony = (f: (s: StronaEdycji[]) => StronaEdycji[], pole?: string) => zmien((x) => ({ ...x, strony: f(x.strony) }), pole)

    const p = d.pola
    const powiazan = p.peopleIds.length + p.spatial.length + p.relation.length + p.subject.length + p.collections.length + p.institutions.length
    const braki = brakiPraw(p).length, zTekstem = d.strony.filter((s) => tekstStrony(d.objasnienia, s.id, 'odczyt')).length
    const ile: Record<Zakladka, React.ReactNode> = {
        dane: !p.title.trim() || (p.temporal && !czyPoprawnaEdtf(p.temporal)) ? <span className="wa-ile wa-ile-brak" aria-label="do poprawy">!</span> : null,
        tekst: d.strony.length ? <span className="wa-ile" aria-label={`odczytane ${zTekstem} z ${d.strony.length}`}>{zTekstem}/{d.strony.length}</span> : null,
        objasnienia: d.objasnienia.some((o) => !calaStrona(o)) ? <span className="wa-ile">{d.objasnienia.filter((o) => !calaStrona(o)).length}</span> : null,
        powiazania: powiazan ? <span className="wa-ile">{powiazan}</span> : null,
        prawa: braki ? <span className="wa-ile wa-ile-brak" aria-label={`brakuje ${braki}`}>{braki}</span> : null,
    }
    const klawiszZakl = (ev: React.KeyboardEvent) => {
        const i = ZAKLADKI.findIndex(([k]) => k === zakl), n = { ArrowRight: (i + 1) % 5, ArrowLeft: (i + 4) % 5, Home: 0, End: 4 }[ev.key]
        if (n === undefined) return
        ev.preventDefault(); ustawZakl(ZAKLADKI[n][0]); document.getElementById(`wa-z-${ZAKLADKI[n][0]}`)?.focus()
    }
    const wsp = { id, dane: d, zmien }
    return (
        <div className="wa">
            <PasekEdytora e={e} tytul={p.title || 'bez tytułu'} wstecz={{ href: '/keystatic/panel/lista/materialy', nazwa: 'materiały' }}
                podtytul={[kontekst.nr, RODZAJE_MATERIALOW[p.type] ?? p.type, p.temporal && czyPoprawnaEdtf(p.temporal) ? formatujEdtf(p.temporal) : '', WIDOCZNOSC[p.visibility]].filter(Boolean).join(' · ')}
                etykieta={(s) => etykietaMaterialu(s, d, e.baza)} wartosc={wartoscMaterialu} wiecej={<>
                    <a href={`/archiwum/${id}`} target="_blank" rel="noreferrer">karta na stronie ↗</a>
                    <a href={`/archiwum/${id}/objasnienia.json`} target="_blank" rel="noreferrer">objaśnienia jako plik ↗</a>
                    <a href={`/keystatic/collection/materialy/item/${id}`} onClick={(ev) => { if (e.stan === 'zmiany' && !confirm('Masz tu niezapisane zmiany (zostaną w szkicu). Pełny formularz pokaże ostatnio zapisaną wersję. Przejść?')) ev.preventDefault() }}>pełny formularz (adres, usuwanie)</a>
                </>} />
            {kom && <div className="pn-pasek-kom" role="alert">{kom}</div>}
            <div className="wa-cialo">
                <Skan strony={d.strony} strona={strona} ustawStrone={zmienStrone} podglad={(s) => ({ maly: `${api}/strony?podglad=${s}`, duzy: `${api}/strony?podglad=${s}&w=2400` })}
                    objasnienia={naStronie} rysowanie={zakl === 'objasnienia'} wybrane={wybrane} wybierz={ustawWybrane} dodajObszar={dodajObszar} zmienObszar={zmienObszar}
                    maTekst={(s) => !!tekstStrony(d.objasnienia, s, 'odczyt')} dodajPliki={dodajPliki} wysylanie={wysylanie} zmienStrony={zmienStrony}
                    pusto={d.plik ? <span className="pn-maly">Materiał ma teraz plik {d.plik.split('/').pop()}. Dodane strony skanu pokażą się zamiast obrazu z tego pliku.</span> : undefined} />
                <section className="wa-praca" aria-label="opracowanie">
                    <div className="wa-zakl" role="tablist" aria-label="opracowanie materiału" onKeyDown={klawiszZakl}>
                        {ZAKLADKI.map(([k, n]) => <button key={k} id={`wa-z-${k}`} type="button" role="tab" aria-selected={zakl === k} aria-controls="wa-tresc" tabIndex={zakl === k ? 0 : -1} onClick={() => ustawZakl(k)}>{n}{ile[k]}</button>)}
                    </div>
                    <div id="wa-tresc" className={`wa-tresc wa-tresc-${zakl}`} role="tabpanel" aria-labelledby={`wa-z-${zakl}`} tabIndex={-1}>
                        {zakl === 'dane' && <ZakladkaDane {...wsp} cele={cele} wgrajPlik={(f) => void dodajPliki([f])} wysylanie={wysylanie} />}
                        {zakl === 'tekst' && <ZakladkaTekst {...wsp} strona={strona} ustawStrone={zmienStrone} opracowal={kontekst.opracowal} />}
                        {zakl === 'objasnienia' && <ZakladkaObjasnienia {...wsp} strona={strona} naStronie={naStronie} wybrane={wybrane} wybierz={ustawWybrane} cele={cele} podstawy={kontekst.podstawy} />}
                        {zakl === 'powiazania' && <ZakladkaPowiazania {...wsp} cele={cele} uzycia={kontekst.uzycia} />}
                        {zakl === 'prawa' && <ZakladkaPrawa {...wsp} />}
                    </div>
                </section>
            </div>
        </div>
    )
}

export function wartoscMaterialu(w: unknown, s: Sciezka): string {
    if (s[0] === 'objasnienia' && s.length === 2 && w && typeof w === 'object') return (w as ObjasnienieEdycji).tekst || '(bez tekstu)'
    if (w === undefined || w === null || w === '') return '(puste)'
    if (typeof w === 'boolean') return w ? 'tak' : 'nie'
    if (s[1] === 'type') return RODZAJE_MATERIALOW[String(w)] ?? String(w)
    if (s[1] === 'visibility') return WIDOCZNOSC[String(w)] ?? String(w)
    return typeof w === 'string' ? w : Array.isArray(w) && w.every((x) => typeof x === 'string') ? w.join('\n') : JSON.stringify(w, null, 1)
}
