'use client'
// Warsztat (25.12): opis materiału – ten sam edytor tekstu, co w formularzach Keystatic (pole z keystatic.config.ts: te same przyciski,
// bloki „źródło”, „materiał”, „drzewo”, obrazy), osadzony w naszym ekranie. Treść wchodzi i wychodzi jako tekst Markdoc.
import * as React from 'react'
import { flushSync } from 'react-dom'
import { useTheme } from 'next-themes'
import { KeystarProvider } from '@keystar/ui/core'
import * as wnetrze from '#ks-kontekst'
import config from '@/keystatic.config'
import PolskiKeystatic from '../../../PolskiKeystatic'

type Pliki = Map<string, Uint8Array>
type Pole = {
    Input: (p: { label: string; value: unknown; onChange: (v: unknown) => void; autoFocus: boolean; forceValidation: boolean }) => React.ReactElement
    parse: (v: undefined, a: { content: Uint8Array; other: Pliki; external: Map<string, Pliki>; slug: string }) => unknown
    serialize: (v: unknown, a: { slug: string }) => { content: Uint8Array; other: Pliki; external: Map<string, Pliki> }
}
const POLE = (config as unknown as { collections: { materialy: { schema: { description: Pole } } } }).collections.materialy.schema.description
const Kontekst = (wnetrze as Record<string, React.Context<unknown> | undefined>)[process.env.KS_KONTEKST ?? '']
const KATALOG_OBRAZOW = 'public/images/materialy'
const PUSTY = new Uint8Array()

const zBase64 = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0))
const naBase64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s) }
const obrazyWTresci = (tresc: string, id: string) => [...tresc.matchAll(new RegExp(`/images/materialy/${id}/([^)\\s"]+)`, 'g'))].map((m) => decodeURIComponent(m[1]))

export default function OpisMarkdoc({ id, tresc, obrazy, zmien }: { id: string; tresc: string; obrazy: Record<string, string>; zmien: (tresc: string, obrazy: Record<string, string>) => void }) {
    const { resolvedTheme } = useTheme()
    // obrazy już zapisane na serwerze: edytor potrzebuje ich zawartości, inaczej potraktowałby je jak zwykły tekst
    const [zSerwera, ustawZSerwera] = React.useState<Pliki | null>(null)
    const potrzebne = React.useRef(obrazyWTresci(tresc, id).filter((n) => !(n in obrazy)))
    React.useEffect(() => {
        let zywy = true
        void Promise.all(potrzebne.current.map(async (n) => { const r = await fetch(`/images/materialy/${id}/${encodeURIComponent(n)}`).catch(() => null); return [n, r?.ok ? new Uint8Array(await r.arrayBuffer()) : null] as const }))
            .then((l) => { if (zywy) ustawZSerwera(new Map(l.filter((x): x is [string, Uint8Array] => !!x[1]))) })
        return () => { zywy = false }
    }, [id])
    if (!zSerwera) return <span className="pn-maly">wczytuję edytor…</span>
    return (
        <Zapasowy tekst={tresc} zmien={(t) => zmien(t, obrazy)} od_razu={!Kontekst}>
            {Kontekst && <div className="wa-opis pn-ks-opis">
                <PolskiKeystatic />
                <KeystarProvider locale="pl-PL" colorScheme={resolvedTheme === 'dark' ? 'dark' : 'light'}>
                    <Kontekst.Provider value={config}><Edytor id={id} tresc={tresc} obrazy={obrazy} zSerwera={zSerwera} zmien={zmien} /></Kontekst.Provider>
                </KeystarProvider>
            </div>}
        </Zapasowy>
    )
}

/** Gdyby edytor Keystatic się nie uruchomił (np. po aktualizacji paczki) – ten sam tekst w zwykłym polu; reszta ekranu działa dalej. */
class Zapasowy extends React.Component<{ tekst: string; zmien: (t: string) => void; od_razu: boolean; children: React.ReactNode }, { blad: boolean }> {
    state = { blad: false }
    static getDerivedStateFromError() { return { blad: true } }
    componentDidCatch(e: unknown) { console.error('[opis materiału] edytor tekstu nie działa', e) }
    render() {
        if (!this.state.blad && !this.props.od_razu) return this.props.children
        return <><textarea className="pn-in" rows={12} aria-label="opis" value={this.props.tekst} onChange={(e) => this.props.zmien(e.target.value)} /><span className="pn-podp">Edytor z przyciskami jest teraz niedostępny. Tekst możesz poprawiać tutaj, znaczniki {'{% … %}'} zostaw bez zmian.</span></>
    }
}

function Edytor({ id, tresc, obrazy, zSerwera, zmien }: { id: string; tresc: string; obrazy: Record<string, string>; zSerwera: Pliki; zmien: (tresc: string, obrazy: Record<string, string>) => void }) {
    const odczytaj = React.useCallback((t: string, o: Record<string, string>) => {
        const pliki: Pliki = new Map([...zSerwera, ...Object.entries(o).map(([n, b]) => [n, zBase64(b)] as const)])
        try { return { stan: POLE.parse(undefined, { content: new TextEncoder().encode(t), other: new Map(), external: new Map([[KATALOG_OBRAZOW, pliki]]), slug: id }), blad: '' } }
        catch (e) { return { stan: null, blad: e instanceof Error ? e.message : String(e) } }
    }, [id, zSerwera])
    const [e, ustawE] = React.useState(() => ({ ...odczytaj(tresc, obrazy), tresc }))
    // treść zmieniona poza edytorem („cofnij”, „ponów”, wybór w „porównaj”) – edytor czyta ją od nowa
    if (e.tresc !== tresc) ustawE({ ...odczytaj(tresc, obrazy), tresc })
    if (!e.stan) return <div className="pn-kom">Tego opisu nie da się pokazać w edytorze ({e.blad.slice(0, 200)}). Zostaje bez zmian. Popraw go w pełnym formularzu.</div>
    const zmiana = (stan: unknown) => {
        const w = POLE.serialize(stan, { slug: id })
        const nowa = new TextDecoder().decode(w.content ?? PUSTY)
        const nowe: Record<string, string> = {}
        for (const [n, b] of w.external.get(KATALOG_OBRAZOW) ?? []) if (!zSerwera.has(n)) nowe[n] = obrazy[n] ?? naBase64(b)
        // razem, w jednym odświeżeniu: inaczej nowa treść z góry przyszłaby przed stanem edytora i zgubiła kursor
        flushSync(() => { ustawE({ stan, blad: '', tresc: nowa }); if (nowa !== tresc) zmien(nowa, nowe) })
    }
    return <POLE.Input value={e.stan} onChange={zmiana} autoFocus={false} forceValidation={false} label="opis" />
}
