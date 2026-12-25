'use client'
// Warsztat (25.12): lewa część ekranu materiału – skan strony (przybliżanie, obrót, zaznaczanie fragmentów w zakładce „objaśnienia”)
// i pasek stron: dodawanie, kolejność przeciąganiem albo ‹ ›, podpis, usuwanie. Zaznaczenia: Annotorious na OpenSeadragonie.
import * as React from 'react'
import type OpenSeadragon from 'openseadragon'
import type { ImageAnnotation, OpenSeadragonAnnotator } from '@annotorious/openseadragon'
import '@annotorious/openseadragon/annotorious-openseadragon.css'
import { ChevronLeft, ChevronRight, ImagePlus, Maximize, Minus, Plus, RotateCw, Spline, Square, Dot } from 'lucide-react'
import { obrysKsztaltu, poprawKsztalt, type Ksztalt } from '@/lib/objasnienia-widok'
import type { ObjasnienieEdycji, StronaEdycji } from '@/lib/panel/material-model'
import { ROZSZERZENIA_PLIKU } from '@/lib/panel/material-model'

export type Obszar = { x: number; y: number; w: number; h: number; ksztalt?: Ksztalt }
type Narzedzie = 'prostokat' | 'wielokat' | 'punkt'
const zaokr = (n: number) => Math.round(n * 1000) / 1000
const NARZEDZIA: [Narzedzie, string, typeof Square][] = [['prostokat', 'prostokąt', Square], ['wielokat', 'wielokąt', Spline], ['punkt', 'punkt', Dot]]

export interface PodgladStrony { maly: string; duzy: string }
type Uchwyt = { osd: typeof OpenSeadragon; v: OpenSeadragon.Viewer; a: OpenSeadragonAnnotator<ImageAnnotation, ImageAnnotation> }

const naAnno = (o: ObjasnienieEdycji, s: { x: number; y: number }): ImageAnnotation => {
    const x = (o.x / 100) * s.x, y = (o.y / 100) * s.y, w = (o.w / 100) * s.x, h = (o.h / 100) * s.y
    const bounds = { minX: x, minY: y, maxX: x + w, maxY: y + h }
    const selector = o.ksztalt?.k === 'w'
        ? { type: 'POLYGON', geometry: { points: o.ksztalt.p.map(([px, py]) => [(px / 100) * s.x, (py / 100) * s.y]), bounds } }
        : { type: 'RECTANGLE', geometry: { x, y, w, h, bounds } }
    return { id: o.id, bodies: [], target: { annotation: o.id, selector } } as unknown as ImageAnnotation
}
const zAnno = (a: ImageAnnotation, s: { x: number; y: number }): Obszar | null => {
    const sel = a.target.selector as unknown as { type: string; geometry: { points?: [number, number][]; bounds: { minX: number; minY: number; maxX: number; maxY: number } } }
    const proc = (v: number, maks: number) => zaokr(Math.min(100, Math.max(0, (v / maks) * 100)))
    if (sel.type === 'POLYGON' && sel.geometry.points && sel.geometry.points.length >= 3) {
        const k = poprawKsztalt({ k: 'w', p: sel.geometry.points.map(([px, py]) => [proc(px, s.x), proc(py, s.y)]) })
        return k ? { ...obrysKsztaltu(k), ksztalt: k } : null
    }
    const b = sel.geometry.bounds, x = proc(b.minX, s.x), y = proc(b.minY, s.y), x2 = proc(b.maxX, s.x), y2 = proc(b.maxY, s.y)
    return x2 > x && y2 > y ? { x, y, w: zaokr(x2 - x), h: zaokr(y2 - y) } : null
}

export default function Skan({ strony, strona, ustawStrone, podglad, objasnienia, rysowanie, wybrane, wybierz, dodajObszar, zmienObszar, maTekst, dodajPliki, wysylanie, zmienStrony, pusto }: {
    strony: StronaEdycji[]; strona: number; ustawStrone: (i: number) => void; podglad: (plik: string) => PodgladStrony
    /** zaznaczenia bieżącej strony (bez tekstu całej strony) – pokazywane tylko przy włączonym rysowaniu */
    objasnienia: ObjasnienieEdycji[]; rysowanie: boolean; wybrane: string | null; wybierz: (id: string | null) => void
    dodajObszar: (g: Obszar) => void; zmienObszar: (id: string, g: Obszar) => void
    maTekst: (plik: string) => boolean
    dodajPliki: (f: File[]) => void; wysylanie: string; zmienStrony: (f: (s: StronaEdycji[]) => StronaEdycji[], pole?: string) => void
    pusto?: React.ReactNode
}) {
    const pole = React.useRef<HTMLDivElement>(null)
    const [u, ustawU] = React.useState<Uchwyt | null>(null)
    const [otwarta, ustawOtwarta] = React.useState('')
    const [narzedzie, ustawNarzedzie] = React.useState<Narzedzie>('prostokat')
    const [rysuje, ustawRysuje] = React.useState(false)
    const [nad, ustawNad] = React.useState(false)
    const [ciagniety, ustawCiagniety] = React.useState<string | null>(null)
    const plik = strony[strona]?.id, adres = plik ? podglad(plik).duzy : ''
    const jestSkan = !!plik

    // zdarzenia przeglądarki trafiają do aktualnych funkcji
    /** ostatnio narysowane zaznaczenie – nie przybliżamy do niego widoku, jest już przed oczami */
    const narysowane = React.useRef(false)
    const teraz = React.useRef({ narzedzie, rysuje, objasnienia, dodajObszar, zmienObszar, wybierz })
    React.useEffect(() => { teraz.current = { narzedzie, rysuje, objasnienia, dodajObszar, zmienObszar, wybierz } })

    React.useEffect(() => {
        if (!jestSkan || !pole.current) return
        let zywy = true, zrobione: Uchwyt | null = null, nazwy: MutationObserver | null = null
        void Promise.all([import('openseadragon'), import('@annotorious/openseadragon')]).then(([{ default: osd }, { createOSDAnnotator }]) => {
            if (!zywy || !pole.current) return
            const v = osd({
                element: pole.current, showNavigationControl: false, visibilityRatio: 0.5, minZoomImageRatio: 0.5, maxZoomPixelRatio: 4, animationTime: 0.3,
                gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: false, scrollToZoom: true },
            })
            const a = createOSDAnnotator<ImageAnnotation, ImageAnnotation>(v, {
                drawingEnabled: false, drawingMode: 'drag', disableUndoRedoKeys: true, disableDeleteKeys: true, userSelectAction: 'EDIT' as never,
                style: { fill: '#0a6fe0', fillOpacity: 0.1, stroke: '#0a6fe0', strokeOpacity: 0.95, strokeWidth: 2 },
            } as never)
            const rozmiar = () => v.world.getItemAt(0)?.getContentSize()
            v.addHandler('canvas-click', (e) => {
                const ev = e as unknown as { quick: boolean; position: OpenSeadragon.Point; preventDefaultAction: boolean }
                const t = teraz.current, ti = v.world.getItemAt(0), s = rozmiar()
                if (!ev.quick || !t.rysuje || t.narzedzie !== 'punkt' || !ti || !s) return
                ev.preventDefaultAction = true
                const ip = ti.viewportToImageCoordinates(v.viewport.pointFromPixel(ev.position, true))
                const k = poprawKsztalt({ k: 'p', x: zaokr((ip.x / s.x) * 100), y: zaokr((ip.y / s.y) * 100) })
                if (k) { ustawRysuje(false); narysowane.current = true; t.dodajObszar({ ...obrysKsztaltu(k), ksztalt: k }) }
            })
            a.on('createAnnotation', (x) => {
                const s = rozmiar(), g = s ? zAnno(x, s) : null
                a.removeAnnotation(x.id); ustawRysuje(false)
                if (g) { narysowane.current = true; teraz.current.dodajObszar(g) }
            })
            a.on('updateAnnotation', (x) => {
                const s = rozmiar(), g = s ? zAnno(x, s) : null, o = teraz.current.objasnienia.find((y) => y.id === x.id)
                if (!g || !o) return
                // punkt pokazany jako mały kwadrat – po przesunięciu zostaje punktem
                if (o.ksztalt?.k === 'p') { const k = poprawKsztalt({ k: 'p', x: zaokr(g.x + g.w / 2), y: zaokr(g.y + g.h / 2) }); if (k) teraz.current.zmienObszar(x.id, { ...obrysKsztaltu(k), ksztalt: k }); return }
                teraz.current.zmienObszar(x.id, g)
            })
            // Annotorious zaznacza też kształt roboczy, zanim zamienimy go na nasze objaśnienie – taki identyfikator pomijamy
            a.on('selectionChanged', (s) => { const id = s[0]?.id; if (id && teraz.current.objasnienia.some((o) => o.id === id)) teraz.current.wybierz(id) })
            v.addHandler('open', () => { const w = v.world.getItemAt(0); if (w) ustawOtwarta(String((w.source as unknown as { url?: string }).url ?? '')) })
            // uchwyty zaznaczenia nie mają w bibliotece nazwy dla czytnika ekranu
            nazwy = new MutationObserver(() => pole.current?.querySelectorAll('[role=button]:not([aria-label])').forEach((n) => n.setAttribute('aria-label', 'uchwyt zaznaczenia')))
            nazwy.observe(pole.current, { subtree: true, childList: true })
            zrobione = { osd, v, a }
            ustawU(zrobione)
        })
        return () => { zywy = false; nazwy?.disconnect(); zrobione?.a.destroy(); zrobione?.v.destroy(); ustawU(null); ustawOtwarta('') }
    }, [jestSkan])

    React.useEffect(() => { if (u && adres) u.v.open({ type: 'image', url: adres } as unknown as OpenSeadragon.TileSourceOptions) }, [u, adres])
    // zaznaczenia: po otwarciu strony i po każdej zmianie listy (także „cofnij”)
    const klucz = JSON.stringify(objasnienia.map((o) => [o.id, o.x, o.y, o.w, o.h, o.ksztalt]))
    React.useEffect(() => {
        const s = u?.v.world.getItemAt(0)?.getContentSize()
        if (!u || !s || !otwarta) return
        const lista = rysowanie ? teraz.current.objasnienia.map((o) => naAnno(o, s)) : []
        const zazn = u.a.getSelected()[0]?.id
        u.a.setAnnotations(lista, true)
        if (zazn && lista.some((x) => x.id === zazn)) u.a.setSelected(zazn, true)
    }, [u, otwarta, klucz, rysowanie])
    React.useEffect(() => {
        if (!u) return
        u.a.setDrawingTool(narzedzie === 'wielokat' ? 'polygon' : 'rectangle')
        u.a.setDrawingEnabled(rysowanie && rysuje && narzedzie !== 'punkt')
    }, [u, narzedzie, rysuje, rysowanie])
    React.useEffect(() => {
        if (!u || !otwarta || !rysowanie) return
        if (!wybrane) { u.a.cancelSelected(); return }
        if (u.a.getSelected()[0]?.id === wybrane) return
        const t = window.setTimeout(() => { if (u.a.getAnnotationById(wybrane)) { u.a.setSelected(wybrane, true); if (!narysowane.current) u.a.fitBoundsWithConstraints(wybrane, { padding: 80 } as never) } narysowane.current = false }, 30)
        return () => window.clearTimeout(t)
    }, [u, otwarta, wybrane, rysowanie])

    const powieksz = (r: number) => { u?.v.viewport.zoomBy(r); u?.v.viewport.applyConstraints() }
    const przenies = (id: string, cel: number) => zmienStrony((l) => { const x = l.find((s) => s.id === id); if (!x || cel < 0 || cel >= l.length) return l; const r = l.filter((s) => s !== x); r.splice(cel, 0, x); return r })
    const dopilnuj = (n: number) => ustawStrone(Math.max(0, Math.min(strony.length - 1, n)))
    const opuszczone = (e: React.DragEvent) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); ustawNad(false); dodajPliki([...e.dataTransfer.files]) }

    return (
        <section className={`wa-skan${nad ? ' wa-nad' : ''}`} aria-label="skan"
            onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); ustawNad(true) } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) ustawNad(false) }} onDrop={opuszczone}>
            {jestSkan ? (
                <>
                    <div className="wa-narz">
                        <span className="wa-grupa">
                            <button type="button" className="pn-btn" aria-label="poprzednia strona" disabled={strona === 0} onClick={() => dopilnuj(strona - 1)}><ChevronLeft aria-hidden /></button>
                            <b>strona {strona + 1} z {strony.length}</b>
                            <button type="button" className="pn-btn" aria-label="następna strona" disabled={strona >= strony.length - 1} onClick={() => dopilnuj(strona + 1)}><ChevronRight aria-hidden /></button>
                        </span>
                        {rysowanie && (
                            <span className="wa-grupa">
                                <span className="pn-seg" role="group" aria-label="kształt zaznaczenia">{NARZEDZIA.map(([n, t, Ik]) => <button key={n} type="button" aria-pressed={narzedzie === n} aria-label={t} title={t} onClick={() => ustawNarzedzie(n)}><Ik aria-hidden /></button>)}</span>
                                <button type="button" className={`pn-btn${rysuje ? ' pn-btn-gl' : ''}`} aria-pressed={rysuje} onClick={() => ustawRysuje(!rysuje)}>{rysuje ? 'anuluj zaznaczanie' : '+ zaznacz fragment'}</button>
                            </span>
                        )}
                        <span className="wa-grupa wa-zoom">
                            <button type="button" className="pn-btn" aria-label="pomniejsz" onClick={() => powieksz(1 / 1.3)}><Minus aria-hidden /></button>
                            <button type="button" className="pn-btn" aria-label="powiększ" onClick={() => powieksz(1.3)}><Plus aria-hidden /></button>
                            <button type="button" className="pn-btn" aria-label="cała strona" onClick={() => { u?.v.viewport.setRotation(0); u?.v.viewport.goHome() }}><Maximize aria-hidden /></button>
                            <button type="button" className="pn-btn" aria-label="obróć w prawo" onClick={() => u?.v.viewport.setRotation(u.v.viewport.getRotation() + 90)}><RotateCw aria-hidden /></button>
                        </span>
                    </div>
                    {rysuje && <div className="wa-podpowiedz" role="status">{{ prostokat: 'Przeciągnij na skanie wokół wyrazu, linijki albo pieczęci.', wielokat: 'Klikaj kolejne wierzchołki. Dwuklik kończy.', punkt: 'Kliknij miejsce na skanie.' }[narzedzie]}</div>}
                    <div ref={pole} className={`wa-pole${rysuje ? ' wa-rysuje' : ''}`} />
                </>
            ) : (
                <label className="wa-upusc">
                    <ImagePlus aria-hidden />
                    <b>{wysylanie || 'upuść tu skany albo zdjęcia'}</b>
                    <span className="pn-maly">kilka naraz · JPG, PNG, WebP, TIFF · także PDF, nagranie albo film</span>
                    <span className="pn-btn pn-btn-gl">wybierz pliki</span>
                    <span className="pn-maly">Kolejność według nazw plików, potem zmienisz ją przeciąganiem.</span>
                    {pusto}
                    <input type="file" multiple className="wa-plik" accept="image/*,.tif,.tiff,.pdf,audio/*,video/*" aria-label="wybierz pliki" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) dodajPliki(f) }} />
                </label>
            )}
            {strony.length > 0 && (
                <div className="wa-strony">
                    <ul aria-label="strony">
                        {strony.map((s, i) => (
                            <li key={s.id} draggable onDragStart={(e) => { ustawCiagniety(s.id); e.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => ustawCiagniety(null)}
                                onDragOver={(e) => { if (ciagniety) e.preventDefault() }} onDrop={(e) => { if (!ciagniety) return; e.preventDefault(); e.stopPropagation(); przenies(ciagniety, i); ustawCiagniety(null) }}>
                                <button type="button" className="wa-str" aria-current={i === strona} aria-label={`strona ${i + 1}${s.podpis ? `, ${s.podpis}` : ''}${maTekst(s.id) ? ', ma odczyt' : ''}`} title={s.podpis} onClick={() => ustawStrone(i)}>
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={podglad(s.id).maly} alt="" draggable={false} loading="lazy" /><i>{i + 1}</i>{maTekst(s.id) && <em aria-hidden="true">✓</em>}
                                </button>
                            </li>
                        ))}
                        <li>
                            <label className="wa-str wa-str-nowa"><ImagePlus aria-hidden />{wysylanie ? 'wysyłam…' : 'dodaj strony'}
                                <input type="file" multiple className="wa-plik" accept="image/*,.tif,.tiff" aria-label="dodaj strony" disabled={!!wysylanie} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) dodajPliki(f) }} /></label>
                        </li>
                    </ul>
                    {plik && (
                        <span className="wa-strona-opis">
                            <input className="pn-in" value={strony[strona].podpis ?? ''} placeholder="podpis strony, np. verso" aria-label={`podpis strony ${strona + 1}`}
                                onChange={(e) => zmienStrony((l) => l.map((s) => (s.id === plik ? { id: s.id, ...(e.target.value ? { podpis: e.target.value } : {}) } : s)), `podpis-${plik}`)} />
                            <span className="wa-grupa">
                                <button type="button" className="pn-btn pn-btn-maly" aria-label="przesuń stronę wcześniej" disabled={strona === 0} onClick={() => { przenies(plik, strona - 1); ustawStrone(strona - 1) }}>‹</button>
                                <button type="button" className="pn-btn pn-btn-maly" aria-label="przesuń stronę dalej" disabled={strona >= strony.length - 1} onClick={() => { przenies(plik, strona + 1); ustawStrone(strona + 1) }}>›</button>
                                <button type="button" className="pn-btn pn-btn-maly pn-blad" onClick={() => { zmienStrony((l) => l.filter((s) => s.id !== plik)); dopilnuj(Math.min(strona, strony.length - 2)) }}>usuń stronę</button>
                            </span>
                        </span>
                    )}
                </div>
            )}
            {wysylanie && jestSkan && <div className="wa-podpowiedz" role="status">{wysylanie}</div>}
        </section>
    )
}

/** Wysyłka plików po kolei; zwraca dodane strony, ewentualny plik (nagranie, film, PDF) i komunikat o tym, czego nie dodano. */
export async function wyslijPliki(url: string, pliki: File[], postep: (t: string) => void): Promise<{ strony: string[]; plik: string | null; blad: string }> {
    const kolejne = [...pliki].sort((a, b) => a.name.localeCompare(b.name, 'pl', { numeric: true }))
    const strony: string[] = []; let plik: string | null = null
    const bledy: string[] = []
    for (const [i, f] of kolejne.entries()) {
        postep(`wysyłam ${i + 1} z ${kolejne.length}: ${f.name}`)
        if (ROZSZERZENIA_PLIKU.test(f.name) && plik) { bledy.push(`„${f.name}” pominięto: materiał może mieć jeden plik PDF, nagranie albo film.`); continue }
        const fd = new FormData(); fd.append('plik', f)
        const r = await fetch(url, { method: 'POST', body: fd }).catch(() => null)
        const j = (r ? await r.json().catch(() => ({})) : {}) as { rodzaj?: string; nazwa?: string; blad?: string }
        if (!r?.ok || !j.nazwa) { bledy.push(`„${f.name}”: ${j.blad ?? (r?.status === 413 ? 'za duży plik dla serwera.' : 'nie udało się wysłać.')}`); if (!r) break; continue }
        if (j.rodzaj === 'plik') plik = j.nazwa; else strony.push(j.nazwa)
    }
    postep('')
    return { strony, plik, blad: bledy.join(' ') }
}
