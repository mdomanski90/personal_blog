import { plikKalendarza, sprawdzDostep, wczytajUstawienia, zablokowany, zapiszNieudana } from '@/lib/kalendarz/dane'
import { KALENDARZE } from '@/lib/kalendarz/ustawienia'

// Kalendarz rocznic dla Home Assistanta: /kalendarz/<adres>.ics, tylko do odczytu. Hasło w nagłówku (Basic), nie w adresie – adres trafia
// do dzienników nginx, hasło nie. Bez hasła 401 (inaczej Home Assistant o nie nie zapyta), a złe hasło, adres unieważniony lub
// nieznany i przekroczony limit prób – takie samo 404 bez wyjaśnienia.
export const dynamic = 'force-dynamic'

const WSPOLNE = { 'Cache-Control': 'private, no-cache', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'X-Content-Type-Options': 'nosniff', Vary: 'Authorization' }
const TEKST = { ...WSPOLNE, 'Content-Type': 'text/plain; charset=utf-8' }
const nieMa = () => new Response('Nie znaleziono', { status: 404, headers: TEKST })

export async function GET(req: Request, { params }: { params: Promise<{ plik: string }> }) {
    const ip = req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'lokalnie'
    if (zablokowany(ip)) return nieMa()
    const id = /^([a-z0-9]{8,40})\.ics$/.exec((await params).plik)?.[1]
    try {
        const d = id ? sprawdzDostep(wczytajUstawienia(), id, req.headers.get('authorization')) : { stan: 'brak' as const }
        if (d.stan === 'haslo') return new Response('Podaj hasło', { status: 401, headers: { ...TEKST, 'WWW-Authenticate': 'Basic realm="kalendarz", charset="UTF-8"' } })
        if (d.stan === 'brak') { zapiszNieudana(ip); return nieMa() }
        return new Response(await plikKalendarza(d.kalendarz), { headers: { ...WSPOLNE, 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `inline; filename="${KALENDARZE[d.kalendarz].nazwa.toLowerCase().replace(/ /g, '-').replace('ż', 'z').replace('ą', 'a')}.ics"` } })
    } catch (e) {
        // sam komunikat – bez adresu i nagłówków żądania
        console.error(`[kalendarz] ${e instanceof Error ? e.message : 'błąd'}`)
        return new Response('Chwilowo niedostępne', { status: 503, headers: TEKST })
    }
}
