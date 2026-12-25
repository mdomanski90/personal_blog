import { KonfliktKalendarza, nadajHaslo, uniewaznijAdres, UZYTKOWNIK, wczytajUstawienia, zapiszZmiane, type ZmianaUstawien } from '@/lib/kalendarz/dane'
import { dlaPanelu, osobyKalendarza, podglad } from '@/lib/kalendarz/panel'
import { jestKalendarzem, KALENDARZE } from '@/lib/kalendarz/ustawienia'
import { brakDostepu } from '@/lib/plany/dane'

// Ustawienia kalendarza rocznic. Tylko administrator, także odczyt (lib/konta/model.ts uprawnieniaTrasy) – lista obejmuje osoby żyjące.
export const dynamic = 'force-dynamic'
const json = (dane: unknown, status = 200) => Response.json(dane, { status, headers: { 'Cache-Control': 'no-store' } })

export async function GET(req: Request) {
    const b = brakDostepu(req); if (b) return b
    try {
        const [ustawienia, osoby] = await Promise.all([dlaPanelu(wczytajUstawienia()), osobyKalendarza()])
        return json({ ustawienia, osoby })
    } catch (e) { return json({ blad: e instanceof Error ? e.message : 'Nie udało się wczytać ustawień.' }, 500) }
}

export async function POST(req: Request) {
    const b = brakDostepu(req); if (b) return b
    const d = await req.json().catch(() => null) as { akcja?: string; wersja?: number; kalendarz?: unknown; ustawienia?: ZmianaUstawien } | null
    const wersja = Number.isInteger(d?.wersja) ? d!.wersja! : -1
    try {
        if (d?.akcja === 'podglad') return json(await podglad(d.ustawienia))
        if (d?.akcja === 'zapisz' && d.ustawienia) return json({ ustawienia: await dlaPanelu(await zapiszZmiane(d.ustawienia, wersja)) })
        if (d?.akcja === 'haslo' && jestKalendarzem(d.kalendarz)) {
            const w = nadajHaslo(d.kalendarz, wersja)
            console.log(`[kalendarz] nowe hasło: ${KALENDARZE[d.kalendarz].nazwa}`)
            return json({ ustawienia: await dlaPanelu(w.ustawienia), haslo: w.haslo, uzytkownik: UZYTKOWNIK })
        }
        if (d?.akcja === 'uniewaznij' && jestKalendarzem(d.kalendarz)) {
            const u = uniewaznijAdres(d.kalendarz, wersja)
            console.log(`[kalendarz] unieważniono adres: ${KALENDARZE[d.kalendarz].nazwa}`)
            return json({ ustawienia: await dlaPanelu(u) })
        }
    } catch (e) {
        if (e instanceof KonfliktKalendarza) return json({ blad: e.message }, 409)
        console.error(`[kalendarz] ${e instanceof Error ? e.message : 'błąd'}`)
        return json({ blad: 'Nie udało się zapisać ustawień kalendarza. Nic nie zmieniono.' }, 500)
    }
    return json({ blad: 'Nieznane polecenie.' }, 400)
}
