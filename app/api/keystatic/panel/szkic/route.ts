import { brakDostepu, wczytajPlan } from '@/lib/plany/dane'
import { planUkryty } from '@/lib/plany/tylko-ja'
import { odmowaOsobyZyjacej } from '@/lib/konta/zyjacy'
import { poziomPanelu, widziTylkoJaZadanie } from '@/lib/konta/straz'
import { material } from '@/lib/archiwum'
import { dobrySzkic, MAKS_SZKICU, mojeSzkice, usunSzkicPozycji, wczytajSzkicPozycji, zapiszSzkicPozycji, type RodzajSzkicu } from '@/lib/panel/szkice'

// Warsztat (25.12): szkic niezapisanych zmian osoby, materiału albo planu – własny dla konta. Dostęp jak do samej pozycji.
export const dynamic = 'force-dynamic'
const BEZ_PAMIECI = { headers: { 'Cache-Control': 'no-store' } }

async function sprawdz(req: Request): Promise<{ b: Response } | { b?: undefined; rodzaj: RodzajSzkicu; id: string }> {
    const b = brakDostepu(req); if (b) return { b }
    const q = new URL(req.url).searchParams, rodzaj = q.get('rodzaj'), id = q.get('id') ?? ''
    if (!dobrySzkic(rodzaj, id)) return { b: Response.json({ blad: 'zły identyfikator' }, { status: 400 }) }
    if (rodzaj === 'osoba') { const z = await odmowaOsobyZyjacej(req, id); if (z) return { b: z } }
    if (rodzaj === 'plan') { const p = await wczytajPlan(id); if (!p || (planUkryty(p) && !widziTylkoJaZadanie(req))) return { b: Response.json({ blad: 'nie ma takiego planu' }, { status: 404 }) } }
    if (rodzaj === 'material' && !(await material(id, poziomPanelu(req)))) return { b: Response.json({ blad: 'Nie ma takiego materiału.' }, { status: 404 }) }
    return { rodzaj, id }
}

export async function GET(req: Request) {
    // bez parametrów: lista własnych szkiców (sam rodzaj, identyfikator i czas)
    if (!new URL(req.url).searchParams.has('rodzaj')) { const b = brakDostepu(req); return b ?? Response.json(await mojeSzkice(), BEZ_PAMIECI) }
    const r = await sprawdz(req); if (r.b) return r.b
    return Response.json(await wczytajSzkicPozycji(r.rodzaj, r.id), BEZ_PAMIECI)
}

export async function PUT(req: Request) {
    const r = await sprawdz(req); if (r.b) return r.b
    const t = await req.text()
    if (t.length > MAKS_SZKICU) return Response.json({ blad: 'Szkic jest za duży.' }, { status: 413 })
    let d: { dane?: unknown; baza?: unknown; wersja?: unknown } | null = null
    try { d = JSON.parse(t) } catch { /* niżej */ }
    if (!d || typeof d.dane !== 'object' || !d.dane || typeof d.baza !== 'object' || !d.baza) return Response.json({ blad: 'brak danych' }, { status: 400 })
    return Response.json({ czas: await zapiszSzkicPozycji(r.rodzaj, r.id, { dane: d.dane, baza: d.baza, wersja: d.wersja ?? null }) })
}

export async function DELETE(req: Request) {
    const r = await sprawdz(req); if (r.b) return r.b
    await usunSzkicPozycji(r.rodzaj, r.id)
    return Response.json({ ok: true })
}
