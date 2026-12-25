'use client'
// Warsztat (25.12): nowy materiał – upuszczenie skanów i pięć pól. Wszystko jest szkicem (skany czekają w osobnym katalogu na serwerze),
// dopóki nie klikniesz „zapisz materiał”; potem otwiera się zwykły ekran materiału z zakładkami.
import * as React from 'react'
import { czyPoprawnaEdtf, formatujEdtf } from '@/lib/edtf'
import { identyfikatorZNazwy } from '@/lib/tekst'
import { RODZAJE_MATERIALOW } from '@/lib/materialy'
import { NOWY_PLIK, nowyZnacznik, PUSTE_POLA, type EdytowanyMaterial, type StronaEdycji } from '@/lib/panel/material-model'
import type { CelPowiazania } from '../../../wspolne/PolePowiazan'
import PasekEdytora from '../../../wspolne/PasekEdytora'
import { szkicNaSerwerze, useEdycja } from '../../../wspolne/useEdycja'
import Skan, { wyslijPliki } from '../warsztat/Skan'
import { Powiazane } from '../warsztat/Zakladki'
import { etykietaMaterialu, wartoscMaterialu } from '../warsztat/Warsztat'

type Nowy = EdytowanyMaterial & { adres: string; skany: string }
const pusty = (): Nowy => ({ pola: { ...PUSTE_POLA, visibility: 'ja', dateSubmitted: new Date().toISOString().slice(0, 10) }, tresc: '', obrazy: {}, strony: [], objasnienia: [], plik: null, adres: '', skany: '' })

export default function NowyMaterial() {
    const e = useEdycja<Nowy, null>(() => ({
        wczytaj: async () => ({ ok: true, dane: pusty(), wersja: null }),
        zapisz: async (n) => {
            const { adres, skany, ...dane } = n
            const id = adres || identyfikatorZNazwy(n.pola.title)
            const r = await fetch('/api/keystatic/materialy/nowy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, dane, skany: skany || nowyZnacznik() }) }).catch(() => null)
            const j = (r ? await r.json().catch(() => null) : null) as { id?: string; blad?: string } | null
            if (!r?.ok || !j?.id) return { ok: false, blad: j?.blad ?? (r ? `błąd serwera (${r.status}).` : 'brak połączenia z serwerem.') }
            window.setTimeout(() => window.location.assign(`/keystatic/panel/materialy/${j.id}`), 50)
            return { ok: true, dane: n, wersja: null }
        },
        szkic: szkicNaSerwerze('nowy-material', 'nowy'),
    }))
    const [miejsca, ustawMiejsca] = React.useState<CelPowiazania[]>([])
    const [strona, ustawStrone] = React.useState(0)
    const [wysylanie, ustawWysylanie] = React.useState('')
    const [kom, ustawKom] = React.useState('')
    const [wlasnyAdres, ustawWlasnyAdres] = React.useState(false)
    React.useEffect(() => { fetch('/api/keystatic/osoby').then((r) => r.json()).then((d: { miejsca?: { id: string; nazwa: string }[] }) => ustawMiejsca((d.miejsca ?? []).map((m) => ({ ...m, rodzaj: 'miejsce' })))).catch(() => {}) }, [])
    const d = e.dane
    if (!d) return <p className="pn-szary" role="status">{e.blad || 'wczytuję…'}</p>
    const p = d.pola, adres = d.adres || identyfikatorZNazwy(p.title), dataOk = !p.temporal || czyPoprawnaEdtf(p.temporal)
    const ustaw = (zm: Partial<typeof p>) => e.zmien((x) => ({ ...x, pola: { ...x.pola, ...zm } }), Object.keys(zm).join())
    const dodajPliki = async (pliki: File[]) => {
        ustawKom('')
        // znacznik katalogu skanów powstaje przy pierwszym pliku i zostaje w szkicu
        const skany = d.skany || nowyZnacznik()
        if (!d.skany) e.zmien((x) => ({ ...x, skany }))
        const w = await wyslijPliki(`/api/keystatic/materialy/nowy/pliki?skany=${skany}`, pliki, ustawWysylanie)
        ustawWysylanie('')
        if (w.blad) ustawKom(w.blad)
        if (w.strony.length || w.plik) e.zmien((x) => ({ ...x, strony: [...x.strony, ...w.strony.map((s) => ({ id: s }))], ...(w.plik ? { plik: `${NOWY_PLIK}${w.plik}` } : {}) }))
    }
    const podglad = (s: string) => { const u = `/api/keystatic/materialy/nowy/pliki?skany=${d.skany}&podglad=${s}`; return { maly: u, duzy: `${u}&w=2400` } }
    return (
        <div className="wa">
            <PasekEdytora e={e} tytul={p.title || 'nowy materiał'} podtytul="nowy · widzisz go tylko Ty, dopóki nie zapiszesz" wstecz={{ href: '/keystatic/panel/lista/materialy', nazwa: 'materiały' }} zapiszTekst="zapisz materiał" pusty="jeszcze nic nie wpisano" etykieta={(s) => etykietaMaterialu(s, d, null)} wartosc={wartoscMaterialu} />
            {kom && <div className="pn-pasek-kom" role="alert">{kom}</div>}
            <div className="wa-cialo">
                <Skan strony={d.strony} strona={Math.min(strona, Math.max(0, d.strony.length - 1))} ustawStrone={ustawStrone} podglad={podglad} objasnienia={BRAK} rysowanie={false} wybrane={null} wybierz={nic} dodajObszar={nic} zmienObszar={nic} maTekst={() => false}
                    dodajPliki={dodajPliki} wysylanie={wysylanie} zmienStrony={(f: (s: StronaEdycji[]) => StronaEdycji[], pole?: string) => e.zmien((x) => ({ ...x, strony: f(x.strony) }), pole)} pusto={d.plik ? <span className="pn-maly">Wgrano plik (PDF, nagranie albo film). Skany możesz dodać też później.</span> : undefined} />
                <section className="wa-praca" aria-label="dane">
                    <div className="wa-tresc">
                        <h2>na początek wystarczy pięć pól</h2>
                        <div className="wa-pola">
                            <label className="pn-pole wa-cala"><span>tytuł</span><input className="pn-in" value={p.title} onChange={(ev) => ustaw({ title: ev.target.value })} placeholder="np. Akt urodzenia Jana Nowaka" /></label>
                            <label className="pn-pole"><span>rodzaj</span><select className="pn-in" value={p.type} onChange={(ev) => ustaw({ type: ev.target.value })}>{Object.entries(RODZAJE_MATERIALOW).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
                            <label className="pn-pole"><span>data powstania</span><input className="pn-in" value={p.temporal} aria-invalid={!dataOk || undefined} onChange={(ev) => ustaw({ temporal: ev.target.value.trim() })} /><span className={dataOk ? 'pn-podp' : 'pn-podp pn-blad'}>{!dataOk ? 'Nieczytelna data. Np. 1868-03-10, 1868, 1868?, 1868~' : p.temporal ? `na stronie: ${formatujEdtf(p.temporal)}` : 'np. 1868-03-10 albo 1868'}</span></label>
                            <Powiazane etykieta="miejsca" wybrane={p.spatial} cele={miejsca} dodaj={(c) => ustaw({ spatial: [...p.spatial, c.id] })} usun={(x) => ustaw({ spatial: p.spatial.filter((y) => y !== x) })} placeholder="dodaj miejsce" />
                            <label className="pn-pole"><span>kto może zobaczyć</span><select className="pn-in" value={p.visibility} onChange={(ev) => ustaw({ visibility: ev.target.value })}><option value="ja">tylko ja – do czasu opracowania</option><option value="bliscy">bliscy (po zalogowaniu)</option><option value="publiczne">wszyscy</option></select></label>
                        </div>
                        {wlasnyAdres
                            ? <label className="pn-pole"><span>adres strony</span><input className="pn-in" value={d.adres} placeholder={identyfikatorZNazwy(p.title)} onChange={(ev) => e.zmien((x) => ({ ...x, adres: ev.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-{2,}/g, '-').replace(/^-/, '') }), 'adres')} /><span className="pn-podp">małe litery bez polskich znaków, cyfry i łączniki; po zapisaniu lepiej go nie zmieniać</span></label>
                            : <span className="pn-maly">{adres ? <>Adres strony: /archiwum/{adres}. </> : 'Adres strony utworzy się z tytułu. '}<button type="button" className="pn-link-btn" onClick={() => ustawWlasnyAdres(true)}>zmień</button></span>}
                        <span className="pn-maly">Opis, tekst stron, objaśnienia, powiązania i prawa uzupełnisz w zakładkach po zapisaniu.</span>
                    </div>
                </section>
            </div>
        </div>
    )
}
const BRAK: never[] = []
const nic = () => {}
