import { brakDostepu } from '@/lib/plany/dane'
import { zapiszWarsztat } from '@/lib/panel/warsztat-materialu'
import { usunSzkicPozycji } from '@/lib/panel/szkice'
import { POST as zapisKeystatic } from '@/app/api/keystatic/[[...params]]/route'

// Warsztat (25.12): nowy materiał – skany czekają w katalogu „szkic-…”, przy zapisie przechodzą do materiału.
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
    const b = brakDostepu(req); if (b) return b
    const d = (await req.json().catch(() => null)) as { id?: unknown; dane?: unknown; skany?: unknown } | null
    if (typeof d?.id !== 'string' || typeof d.skany !== 'string') return Response.json({ blad: 'brak danych' }, { status: 400 })
    const w = await zapiszWarsztat(req, d.id, d.dane, null, zapisKeystatic, d.skany)
    if (!w.ok) return Response.json({ blad: w.blad }, { status: w.status })
    await usunSzkicPozycji('nowy-material', 'nowy').catch(() => {})
    return Response.json({ id: d.id })
}
