import { brakDostepu } from '@/lib/plany/dane'
import { poziomPanelu } from '@/lib/konta/straz'
import { celeSieci, material, parafie } from '@/lib/archiwum'
import { zbiory } from '@/lib/paczka5'
import { ID_MATERIALU } from '@/lib/strony-materialow'
import { numerKat } from '@/lib/katalog/dane'
import { wczytajWarsztat, zapiszWarsztat } from '@/lib/panel/warsztat-materialu'
import { zapiszOstatniMaterial } from '@/lib/panel/praca'
import { usunSzkicPozycji } from '@/lib/panel/szkice'
import type { WersjeMaterialu } from '@/lib/panel/material-model'
import { POST as zapisKeystatic } from '@/app/api/keystatic/[[...params]]/route'

// Warsztat (25.12): jeden ekran materiału – odczyt całości i zapis całości z kontrolą wersji (lib/panel/warsztat-materialu.ts).
export const dynamic = 'force-dynamic'
type P = { params: Promise<{ id: string }> }

async function sprawdz(req: Request, params: P['params']) {
    const b = brakDostepu(req); if (b) return { b }
    const { id } = await params
    if (!ID_MATERIALU.test(id)) return { b: Response.json({ blad: 'zły identyfikator' }, { status: 400 }) }
    // P7c (KON-08): materiał „tylko ja” – tylko dla konta z rolą administratora
    const m = await material(id, poziomPanelu(req))
    if (!m) return { b: Response.json({ blad: 'Nie ma takiego materiału.' }, { status: 404 }) }
    return { id, m }
}

export async function GET(req: Request, { params }: P) {
    const r = await sprawdz(req, params); if (r.b) return r.b
    const id = r.id!, poziom = poziomPanelu(req)
    const w = wczytajWarsztat(id)
    if (!w) return Response.json({ blad: 'Nie ma takiego materiału.' }, { status: 404 })
    if (new URL(req.url).searchParams.get('samo') === '1') return Response.json(w, { headers: { 'Cache-Control': 'no-store' } })
    const [{ uzytyW }, { listaPlanow }] = await Promise.all([import('@/lib/panel/uzyty-w'), import('@/lib/plany/dane')])
    const [cele, zb, par, uzycia, plany] = await Promise.all([celeSieci(poziom), zbiory(poziom), parafie(), uzytyW(id, poziom), listaPlanow()])
    // PH-02: objaśnienia tego materiału, które są podstawą elementów planów
    const podstawy: Record<string, { slug: string; tytul: string; element: string }[]> = {}
    for (const p of plany) if (poziom === 'ja' || p.widocznosc !== 'ja') for (const e of p.elementy) if (poziom === 'ja' || e.widocznosc !== 'ja') for (const q of e.podstawa ?? [])
        if (q.material === id && q.objasnienie) (podstawy[q.objasnienie] ??= []).push({ slug: p.slug, tytul: p.tytul, element: e.nazwa || e.nazwaZrodlowa || e.typ })
    return Response.json({
        ...w, nr: numerKat('material', id), opracowal: r.m!.opracowal,
        cele: [...cele.filter((c) => !(c.rodzaj === 'material' && c.id === id)).map((c) => ({ id: c.id, nazwa: c.nazwa, rodzaj: c.rodzaj })), ...zb.map((z) => ({ id: z.id, nazwa: z.nazwa, rodzaj: 'zbior' })), ...par.map((p) => ({ id: p.id, nazwa: p.nazwa, rodzaj: 'parafia' }))],
        uzycia, podstawy,
    }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PUT(req: Request, { params }: P) {
    const r = await sprawdz(req, params); if (r.b) return r.b
    const id = r.id!
    const d = (await req.json().catch(() => null)) as { dane?: unknown; wersja?: WersjeMaterialu } | null
    if (!d?.wersja || typeof d.wersja !== 'object') return Response.json({ blad: 'brak danych' }, { status: 400 })
    const w = await zapiszWarsztat(req, id, d.dane, d.wersja, zapisKeystatic)
    if (!w.ok) return Response.json({ blad: w.blad }, { status: w.status })
    await zapiszOstatniMaterial(r.m!, 'warsztat').catch(() => {})
    await usunSzkicPozycji('material', id).catch(() => {})
    return Response.json(wczytajWarsztat(id))
}
