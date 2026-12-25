'use client'
// Katalog typów planów: widoczność typów, własne typy (znak SVG/PNG, obszar, linia), próg lat dla grobów.
import * as React from 'react'
import { GRUPY, katalog, WZORY, type Rodzaj, type UstawieniaPlanow, type WlasnyTyp } from '@/lib/plany/typy'
import { Probka, WzoryProbek } from '@/app/components/plan/Probka'

const slugify = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)

export default function Typy() {
    const [u, ustawU] = React.useState<UstawieniaPlanow | null>(null)
    const [msg, ustawMsg] = React.useState('')
    const [nowy, ustawNowy] = React.useState<WlasnyTyp>({ id: '', nazwa: '', grupa: 'Własne typy', rodzaj: 'punkt' })
    React.useEffect(() => { fetch('/api/keystatic/plany/ustawienia').then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then(ustawU).catch(() => ustawMsg('Brak dostępu – katalog działa tylko za hasłem panelu.')) }, [])
    const zapisz = async (n: UstawieniaPlanow) => {
        ustawU(n)
        const r = await fetch('/api/keystatic/plany/ustawienia', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(n) })
        ustawMsg(r.ok ? 'zapisano' : 'błąd zapisu')
        window.setTimeout(() => ustawMsg(''), 2500)
    }
    if (!u) return <p className="pn-szary pn-bez-marginesu" role="status">{msg || 'wczytuję…'}</p>
    const typy = katalog(u)
    const ukryte = new Set(u.ukryteTypy)
    const przelacz = (id: string) => zapisz({ ...u, ukryteTypy: ukryte.has(id) ? u.ukryteTypy.filter((x) => x !== id) : [...u.ukryteTypy, id] })
    const wgrajZnak = async (f: File) => {
        const fd = new FormData(); fd.append('plik', f)
        const r = await fetch('/api/keystatic/plany/ustawienia', { method: 'POST', body: fd })
        const j = await r.json()
        if (!r.ok) { ustawMsg(j.blad); return }
        ustawNowy((n) => ({ ...n, svg: j.svg, svgVb: j.svgVb, png: j.png }))
    }
    const dodaj = () => {
        if (!nowy.nazwa.trim()) { ustawMsg('Podaj nazwę typu.'); return }
        if (nowy.rodzaj === 'punkt' && !nowy.svg && !nowy.png) { ustawMsg('Dodaj plik znaku (SVG 24×24 albo PNG 96×96).'); return }
        const id = `wl-${slugify(nowy.nazwa)}-${Date.now().toString(36).slice(-4)}`
        zapisz({ ...u, wlasneTypy: [...u.wlasneTypy, { ...nowy, id }] })
        ustawNowy({ id: '', nazwa: '', grupa: 'Własne typy', rodzaj: 'punkt' })
    }
    const podglad = katalog({ ...u, wlasneTypy: [{ ...nowy, id: 'wl-podglad' }] }).get('wl-podglad')!
    const linia = { kolor: nowy.linia?.kolor ?? '#6b665c', grubosc: nowy.linia?.grubosc ?? 1, kreski: nowy.linia?.kreski ?? 'ciagla' as const } /* styl-dynamiczny: kolor startowy pola wyboru koloru linii */
    return (
        <>
            <WzoryProbek prefix="kt" />
            <header className="pn-naglowek">
                <div className="pn-kol pn-kol-wasko">
                    <h1>typy na planach</h1>
                    <span className="pn-maly">Typ ukryty znika z listy w edytorze, z planów i z legend – a już wprowadzone elementy tego typu zostają w danych i wrócą po włączeniu.</span>
                </div>
                <a className="pn-btn" href="/keystatic/plany">← plany</a>
            </header>
            {msg && <p className="pn-info pn-bez-marginesu" role="status">{msg}</p>}
            <div className="ty-grupy">
                {GRUPY.map((g) => {
                    const L = [...typy.values()].filter((t) => t.grupa === g)
                    if (!L.length) return null
                    return (
                        <section key={g} className="pn-karta" aria-label={g}>
                            <h2>{g}</h2>
                            <div>
                                {L.map((t) => {
                                    const widoczny = !ukryte.has(t.id)
                                    return (
                                        <div key={t.id} className={`ty-wiersz${widoczny ? '' : ' ty-ukryty'}`}>
                                            <Probka typ={t} prefix="kt" />
                                            <span className="pn-rosnie" id={`ty-${t.id}`}>{t.nazwa}</span>
                                            {t.wlasny && <button type="button" className="pn-btn pn-btn-maly" aria-label={`usuń typ ${t.nazwa}`} onClick={() => confirm(`Usunąć typ „${t.nazwa}”? Elementy tego typu przestaną się wyświetlać.`) && zapisz({ ...u, wlasneTypy: u.wlasneTypy.filter((w) => w.id !== t.id) })}>usuń</button>}
                                            <button type="button" role="switch" className="ty-przel" aria-checked={widoczny} aria-labelledby={`ty-${t.id}`} onClick={() => przelacz(t.id)} title={widoczny ? 'widoczny' : 'ukryty'}><i aria-hidden /></button>
                                        </div>
                                    )
                                })}
                            </div>
                        </section>
                    )
                })}
            </div>
            <div className="pn-stosy">
                <section className="pn-karta" aria-labelledby="ty-nowy">
                    <h2 id="ty-nowy">dodaj własny typ</h2>
                    <div className="pn-rzad">
                        <input className="pn-in pn-rosnie" aria-label="nazwa typu" placeholder="nazwa, np. kamień graniczny" value={nowy.nazwa} onChange={(e) => ustawNowy({ ...nowy, nazwa: e.target.value })} />
                        <select className="pn-in" aria-label="rodzaj typu" value={nowy.rodzaj} onChange={(e) => ustawNowy({ id: '', nazwa: nowy.nazwa, grupa: 'Własne typy', rodzaj: e.target.value as Rodzaj })}><option value="punkt">znak (punkt)</option><option value="obszar">obszar</option><option value="linia">linia</option></select>
                    </div>
                    {nowy.rodzaj === 'punkt' && (
                        <label className="pn-kol"><span className="pn-maly">Plik SVG 24×24 z samą kreską (ok. 1,5 px, bez wypełnień – kolor nada strona i zadziała tryb ciemny) albo PNG 96×96 z przezroczystym tłem</span>
                            <input type="file" accept=".svg,image/svg+xml,image/png" onChange={(e) => e.target.files?.[0] && wgrajZnak(e.target.files[0])} /></label>
                    )}
                    {nowy.rodzaj === 'obszar' && (
                        <div className="pn-rzad">
                            <label className="pn-rzad">kolor tła <input type="color" value={nowy.tlo ?? '#e8e4d8' /* styl-dynamiczny: kolor startowy pola wyboru koloru tła */} onChange={(e) => ustawNowy({ ...nowy, tlo: e.target.value })} /></label>
                            <select className="pn-in" aria-label="wzór" value={nowy.wzor ?? ''} onChange={(e) => ustawNowy({ ...nowy, wzor: e.target.value || undefined })}><option value="">bez wzoru</option>{Object.keys(WZORY).filter((k) => WZORY[k].rys).map((k) => <option key={k} value={k}>wzór: {k}</option>)}</select>
                        </div>
                    )}
                    {nowy.rodzaj === 'linia' && (
                        <div className="pn-rzad">
                            <label className="pn-rzad">kolor <input type="color" value={linia.kolor} onChange={(e) => ustawNowy({ ...nowy, linia: { ...linia, kolor: e.target.value } })} /></label>
                            <label className="pn-rzad">grubość <input className="pn-in ty-liczba" type="number" min={0.2} max={10} step={0.2} value={linia.grubosc} onChange={(e) => ustawNowy({ ...nowy, linia: { ...linia, grubosc: +e.target.value } })} /></label>
                            <select className="pn-in" aria-label="kreski" value={linia.kreski} onChange={(e) => ustawNowy({ ...nowy, linia: { ...linia, kreski: e.target.value as 'ciagla' } })}><option value="ciagla">ciągła</option><option value="przerywana">przerywana</option><option value="kropkowana">kropkowana</option></select>
                        </div>
                    )}
                    <div className="pn-rzad">
                        <span className="pn-maly">podgląd:</span>
                        {[18, 26, 40].map((r) => <span key={r} className="ty-podglad"><Probka typ={podglad} prefix="kt" w={r * 1.4} h={r} /></span>)}
                        <button type="button" className="pn-btn pn-btn-gl pn-prawo" onClick={dodaj}>dodaj typ</button>
                    </div>
                </section>
                <section className="pn-karta" aria-labelledby="ty-prog">
                    <h2 id="ty-prog">groby niedawno zmarłych</h2>
                    <label className="pn-rzad">zmarli w ciągu ostatnich
                        <input className="pn-in ty-liczba" type="number" min={0} max={150} value={u.progLat} onChange={(e) => ustawU({ ...u, progLat: +e.target.value })} onBlur={() => zapisz(u)} />lat
                    </label>
                    <span className="pn-maly">Napis, nazwiska i zdjęcia na takich grobach widzą tylko bliscy.</span>
                </section>
            </div>
        </>
    )
}
