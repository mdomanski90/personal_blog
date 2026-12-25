import { NextResponse } from 'next/server'
import { poziomCzytelnika, szukaj, widoczne, type RodzajWyniku } from '@/lib/archiwum'
import { stanOsob } from '@/lib/osoby/dane'
import { opisKrewnych } from '@/lib/osoby/krewni'
import { lataZycia } from '@/lib/osoby/model'
import { LIMIT_PODPOWIEDZI, wybierzPodpowiedzi } from '@/lib/podpowiedzi'

// Podpowiedzi do wyszukiwarki w nagłówku (po 2 literach). SRCH-D-21 (P3): do 8 pozycji (klient podaje 5 na wąskim ekranie) –
// najpierw najwyżej 2 z rodzaju w stałej kolejności, potem dopełnienie (lib/podpowiedzi.ts). Te same zasady widoczności co na /szukaj.

export const dynamic = 'force-dynamic'

const KOLEJNOSC: RodzajWyniku[] = ['miejsce', 'osoba', 'wpis', 'materiał', 'publikacja', 'zbiór', 'księga', 'parafia' /* PACZKA5_2026 */, 'hasło', 'obiekt', 'temat', 'objaśnienie']

export async function GET(req: Request) {
    const u = new URL(req.url).searchParams
    const q = (u.get('q') ?? '').slice(0, 100).trim()
    if (q.length < 2) return NextResponse.json({ q, wyniki: [], razem: 0 })
    const poziom = await poziomCzytelnika()
    const wszystkie = await szukaj(q, poziom)
    // 25.12: osoba z latami życia i najbliższą rodziną (tylko krewni widoczni dla czytelnika)
    const s = await stanOsob(), widac = (x: string) => widoczne(s.widocznosc(x), poziom)
    const osoba = (id: string) => { const o = s.drzewo.osoby.get(id); return o ? [lataZycia(o), opisKrewnych(s, id, widac)].filter(Boolean).join(' · ') : '' }
    const wyniki = wybierzPodpowiedzi(wszystkie, KOLEJNOSC, LIMIT_PODPOWIEDZI(u.get('limit')))
        .map((w) => ({ rodzaj: w.rodzaj, etykieta: w.etykieta, tytul: w.tytul, adres: w.adres, ...(w.rodzaj === 'osoba' ? { opis: osoba(w.id) } : {}), ...(w.przez ? { dopisek: `powiązane z: ${w.przez}` } : {}) }))
    return NextResponse.json({ q, wyniki, razem: wszystkie.length }, { headers: { 'Cache-Control': 'private, max-age=30' } })
}
