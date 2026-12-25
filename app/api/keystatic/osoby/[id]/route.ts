import { brakDostepu } from '@/lib/plany/dane'
import { odmowaOsobyZyjacej, osobaDostepna, rodzinaDostepna } from '@/lib/konta/zyjacy'
import { widziTylkoJaZadanie } from '@/lib/konta/straz'
import { BLAD_TYLKO_JA } from '@/lib/plany/tylko-ja'
import { Konflikt, obrzadekZdarzenia, stanOsob, usunOsobe, zapiszOsobeZRodzinami, type ZapisRazem } from '@/lib/osoby/dane'
import { ID_OSOBY, rokUrodzenia, widocznoscOsoby, type Osoba } from '@/lib/osoby/model'
import { ostrzezeniaWgOsob, skrot } from '@/lib/osoby/serwer'
import { parafie } from '@/lib/archiwum'
import { maBiogram } from '@/lib/osoby/biogramy'
import { zNadaniemNumerow } from '@/lib/katalog/dane'
import { zapiszOstatniePozycje } from '@/lib/panel/praca'
import { nazwaOsoby } from '@/lib/osoby/model'

// Jedna osoba w panelu: dane, rodzina, ostrzeżenia; zapis z kontrolą wersji; usunięcie do kosza.
export const dynamic = 'force-dynamic'

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const b = brakDostepu(req); if (b) return b
    const { id } = await params
    const zyjacy = await odmowaOsobyZyjacej(req, id); if (zyjacy) return zyjacy // P7a: „dane osób żyjących”
    const s = await stanOsob()
    const o = s.drzewo.osoby.get(id)
    if (!o) return Response.json({ blad: 'Nie ma takiej osoby.' }, { status: 404 })
    const rel = s.relacje.get(id) ?? { rodzice: [], malzenstwa: [] }
    // P7a: krewni żyjący – z uprawnieniem; P7c (KON-08): krewni „tylko ja” – z rolą administratora
    const dostepna = osobaDostepna(req)
    const sk = (x?: string) => (x && s.drzewo.osoby.get(x) && dostepna(s, x) ? skrot(s, s.drzewo.osoby.get(x)!) : null)
    const par = await parafie()
    const zWszystkich = [...o.zdarzenia, ...rel.malzenstwa.flatMap((f) => f.zdarzenia)]
    const zParafii = Object.fromEntries(zWszystkich.map((z) => [z.id, obrzadekZdarzenia({ ...z, obrzadek: undefined }, par)?.obrzadek ?? null]))
    const potrzebneOsoby = new Set(o.zdarzenia.flatMap((z) => (z.chrzestni ?? []).map((c) => c.osoba).filter(Boolean) as string[]))
    return Response.json({
        osoba: o,
        biogram: maBiogram(id),
        zyjeAuto: s.zyje(id),
        widocznoscAuto: widocznoscOsoby({ ...o, widocznosc: 'auto' }, s.lata.get(id)),
        rodzice: rel.rodzice.map((f) => ({ rodzina: f, maz: sk(f.maz), zona: sk(f.zona), rodzenstwo: f.dzieci.filter((c) => c !== id).map(sk).filter(Boolean) })),
        malzenstwa: rel.malzenstwa.map((f) => ({ rodzina: f, malzonek: sk(f.maz === id ? f.zona : f.maz), dzieci: f.dzieci.map(sk).filter(Boolean) })),
        osoby: Object.fromEntries([...potrzebneOsoby].map((x) => [x, sk(x)])),
        zrodla: Object.fromEntries([...s.drzewo.zrodla]),
        // PPL-11: „czy żyje?” liczy edytor na bieżąco z wieku (bez daty zgonu – lata od szacowanego roku urodzenia)
        ostrzezenia: ostrzezeniaWgOsob(s, { zycie: false }).get(id) ?? [],
        wiek: s.lata.get(id) != null ? new Date().getFullYear() - s.lata.get(id)! : null,
        wiekSzacowany: rokUrodzenia(o) == null,
        zParafii,
        wszystkie: [...s.drzewo.osoby.values()].filter((x) => dostepna(s, x.id)).map((x) => skrot(s, x)),
    })
}

// KAT-01: po udanym zapisie – numery katalogowe dla nowych pozycji publicznych
export const PUT = zNadaniemNumerow(zapiszPUT)

async function zapiszPUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const b = brakDostepu(req); if (b) return b
    const { id } = await params
    const zyjacy = await odmowaOsobyZyjacej(req, id); if (zyjacy) return zyjacy // P7a: „dane osób żyjących”
    if (!ID_OSOBY.test(id)) return Response.json({ blad: 'zły identyfikator' }, { status: 400 })
    // łatka 25.12: osoba i śluby jednym zapisem (samo „osoba” – jak dotąd)
    const d = (await req.json().catch(() => null)) as { osoba?: Osoba; rodziny?: unknown } | null
    const rodziny = (Array.isArray(d?.rodziny) ? d.rodziny : []) as NonNullable<ZapisRazem['rodziny']>
    if (!d || (!d.osoba && !rodziny.length) || rodziny.some((r) => typeof r?.id !== 'string' || typeof r.wersja !== 'number' || !Array.isArray(r.zdarzenia))) return Response.json({ blad: 'brak danych' }, { status: 400 })
    if (d.osoba && typeof d.osoba.wersja !== 'number') return Response.json({ blad: 'Odśwież stronę – brak wersji osoby.' }, { status: 409 })
    if (rodziny.length) {
        const s = await stanOsob(), dostepna = osobaDostepna(req)
        if (rodziny.some((r) => !rodzinaDostepna(s, r.id, dostepna))) return Response.json({ blad: 'Nie ma takiej rodziny.' }, { status: 400 })
    }
    if (d.osoba?.widocznosc === 'ja' && !widziTylkoJaZadanie(req)) return Response.json({ blad: BLAD_TYLKO_JA }, { status: 403 })
    try {
        const w = await zapiszOsobeZRodzinami(id, { osoba: d.osoba, rodziny })
        const o = w.osoba ?? (await stanOsob()).drzewo.osoby.get(id)!
        await zapiszOstatniePozycje([{ href: `/keystatic/osoby/${id}`, nazwa: `osoba „${nazwaOsoby(o) || id}”`, rodzaj: 'osoba', ...(o.widocznosc !== 'ja' ? { strona: `/osoby/${id}` } : {}) }]).catch(() => {}) // P6a: „wróć do pracy”
        return Response.json({ osoba: o, rodziny: w.rodziny })
    } catch (e) {
        if (e instanceof Konflikt) return Response.json({ blad: e.message }, { status: 409 })
        return Response.json({ blad: e instanceof Error ? e.message : String(e) }, { status: 500 })
    }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const b = brakDostepu(req); if (b) return b
    const { id } = await params
    const zyjacy = await odmowaOsobyZyjacej(req, id); if (zyjacy) return zyjacy // P7a: „dane osób żyjących”
    await usunOsobe(id)
    return Response.json({ ok: true })
}
