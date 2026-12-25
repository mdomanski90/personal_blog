import fs from 'node:fs'
import { brakDostepu } from '@/lib/plany/dane'
import { katalogStron, NAZWA_STRONY } from '@/lib/strony-materialow'
import { ZNACZNIK_SKANOW } from '@/lib/panel/material-model'
import { podgladSkanu, przyjmijPlik } from '@/lib/panel/skany'

// Warsztat (25.12): skany materiału jeszcze niezapisanego – ?skany=szkic-… (katalog nie należy do żadnego materiału, więc strona
// publiczna go nie wydaje). POST – jeden plik, GET ?podglad= – podgląd, DELETE – porzucenie wszystkich.
export const dynamic = 'force-dynamic'

function znacznik(req: Request): { b: Response } | { b?: undefined; z: string; q: URLSearchParams } {
    const b = brakDostepu(req); if (b) return { b }
    const q = new URL(req.url).searchParams, z = q.get('skany') ?? ''
    return ZNACZNIK_SKANOW.test(z) ? { z, q } : { b: Response.json({ blad: 'zły znacznik' }, { status: 400 }) }
}

export async function GET(req: Request) {
    const r = znacznik(req); if (r.b) return r.b
    const p = r.q.get('podglad') ?? ''
    const o = NAZWA_STRONY.test(p) ? await podgladSkanu(r.z, p, r.q.get('w') === '2400') : null
    return o ? new Response(o, { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=3600' } }) : new Response('Nie znaleziono', { status: 404 })
}

export async function POST(req: Request) {
    const r = znacznik(req); if (r.b) return r.b
    const f = (await req.formData().catch(() => null))?.get('plik')
    if (!(f instanceof File)) return Response.json({ blad: 'brak pliku' }, { status: 400 })
    const w = await przyjmijPlik(r.z, f, true)
    return 'blad' in w ? Response.json({ blad: w.blad }, { status: w.status }) : Response.json(w)
}

export async function DELETE(req: Request) {
    const r = znacznik(req); if (r.b) return r.b
    await fs.promises.rm(/*turbopackIgnore: true*/ katalogStron(r.z), { recursive: true, force: true })
    return Response.json({ ok: true })
}
