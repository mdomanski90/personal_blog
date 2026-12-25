// Plik iCalendar (RFC 5545) z wydarzeń całodniowych. Format jest umową z projektem tabletu (raport kalendarza, 25–26.12.2026):
// bez miejsc, notatek, zdjęć i adresów zdjęć; w DESCRIPTION wiersze „klucz: wartość”.
import { przesun, type Wydarzenie } from './wydarzenia'

const escape = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n')

/** Zawijanie do 75 bajtów UTF-8. Wiersz nie kończy się spacją – spacja z końca ginie przy kopiowaniu, a jest częścią tekstu. */
export function zawin(linia: string): string[] {
    const wyn: string[] = []
    let w = '', b = 0
    for (const z of linia) {
        const n = Buffer.byteLength(z)
        if (b + n > 75) {
            const bez = w.replace(/ +$/, ''), spacje = bez.trim() ? w.slice(bez.length) : ''
            wyn.push(spacje ? bez : w)
            w = ` ${spacje}`
            b = w.length
        }
        w += z
        b += n
    }
    wyn.push(w)
    return wyn
}

export interface OpcjePliku {
    nazwa: string
    teraz: Date
    uid: (w: Wydarzenie) => string
    /** pełny adres karty osoby albo null */
    karta: (id: string) => string | null
}

export function opis(w: Wydarzenie, karta: OpcjePliku['karta']): string {
    const karty = w.osoby.map(karta)
    return ([
        ['rodzaj', w.rodzaj], ['rok', w.data.rok], ['lat', w.lat], ['zdanie', w.zdanie], ['kolejnosc', w.kolejnosc],
        ['lata', w.lata], ['pokrewienstwo', w.pokrewienstwo], ['karta', karty[0]], ['karta2', karty[1]],
    ] as const).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}: ${v}`).join('\n')
}

export function plikIcs(L: Wydarzenie[], o: OpcjePliku): string {
    const stempel = o.teraz.toISOString().replace(/[-:]|\.\d{3}/g, '')
    const linie = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//odniepamieci.pl//kalendarz rocznic//PL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${escape(o.nazwa)}`]
    for (const w of L) linie.push(
        'BEGIN:VEVENT', `UID:${o.uid(w)}`, `DTSTAMP:${stempel}`,
        `DTSTART;VALUE=DATE:${w.dnia.replaceAll('-', '')}`, `DTEND;VALUE=DATE:${przesun(w.dnia, 1).replaceAll('-', '')}`,
        `PRIORITY:${w.priorytet}`, `SUMMARY:${escape(w.tytul)}`, `DESCRIPTION:${escape(opis(w, o.karta))}`, 'END:VEVENT',
    )
    linie.push('END:VCALENDAR')
    return linie.flatMap(zawin).join('\r\n') + '\r\n'
}
