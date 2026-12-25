import { brakDostepu } from '@/lib/plany/dane'
import { Konflikt, zapiszZrodlo } from '@/lib/osoby/dane'

// Warsztat (25.12, decyzja 4): nowe źródło do cytowania przy osobach (książka, akt, strona, relacja) i poprawka źródła dodanego w panelu.
// Wpis w _zrodla.json nie pokazuje się nigdzie, dopóki nie zacytuje go zapisana karta osoby.
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
    const b = brakDostepu(req); if (b) return b
    const d = await req.json().catch(() => null)
    if (!d || typeof d !== 'object') return Response.json({ blad: 'brak danych' }, { status: 400 })
    try {
        return Response.json({ zrodlo: await zapiszZrodlo({ ...(typeof d.id === 'string' ? { id: d.id } : {}), tytul: d.tytul, autor: d.autor, wydawca: d.wydawca }) })
    } catch (e) {
        return Response.json({ blad: e instanceof Error ? e.message : String(e) }, { status: e instanceof Konflikt ? 409 : 400 })
    }
}
