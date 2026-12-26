// Przybliżanie dwoma palcami (26.12, domowy tablet) – wspólne dla drzewa na karcie, na pełnym ekranie i całego drzewa.
// Jeden palec przewija jak zwykle (touch-action: pan-x pan-y w globals.css); dwa zmieniają skalę drzewa zamiast całej strony.
import { skalaSzczypania } from '@/lib/osoby/drzewo-zoom'

export function nasluchujSzczypania(el: HTMLElement, o: {
    skala: () => number
    ustaw: (s: number) => void
    /** gdy skala tu nie działa (drzewo we wpisie), strona przybliża się po staremu */
    czynne?: () => boolean
    koniec?: () => void
}): () => void {
    /** początek gestu: odległość palców, skala i punkt drzewa między palcami (w jego własnych jednostkach) */
    let p: { d: number; s: number; tx: number; ty: number } | null = null
    let ramka = 0
    const palce = (e: TouchEvent) => {
        const [a, b] = [e.touches[0], e.touches[1]]
        return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }
    }
    const tresc = () => (el.querySelector('.dr-tresc') ?? el).getBoundingClientRect()
    const start = (e: TouchEvent) => {
        if (e.touches.length !== 2 || !(o.czynne?.() ?? true)) { p = null; return }
        if (e.cancelable) e.preventDefault()
        const t = palce(e), r = tresc(), s = o.skala()
        p = { d: t.d, s, tx: (t.x - r.left) / s, ty: (t.y - r.top) / s }
    }
    const ruch = (e: TouchEvent) => {
        if (!p || e.touches.length !== 2) return
        if (e.cancelable) e.preventDefault()
        const t = palce(e)
        cancelAnimationFrame(ramka)
        ramka = requestAnimationFrame(() => {
            if (!p) return
            const s = skalaSzczypania(p.s, p.d, t.d)
            o.ustaw(s)
            // punkt drzewa chwycony na początku zostaje między palcami; mierzone po zmianie, bo kolumna pokoleń nie rośnie ze skalą
            const r = tresc()
            el.scrollLeft += r.left + p.tx * s - t.x
            el.scrollTop += r.top + p.ty * s - t.y
        })
    }
    const stop = (e: TouchEvent) => { if (p && e.touches.length < 2) { p = null; o.koniec?.() } }
    el.addEventListener('touchstart', start, { passive: false })
    el.addEventListener('touchmove', ruch, { passive: false })
    el.addEventListener('touchend', stop)
    el.addEventListener('touchcancel', stop)
    return () => {
        cancelAnimationFrame(ramka)
        el.removeEventListener('touchstart', start)
        el.removeEventListener('touchmove', ruch)
        el.removeEventListener('touchend', stop)
        el.removeEventListener('touchcancel', stop)
    }
}
