// Warsztat (25.12): edytor tekstu Keystatic osadzony w ekranie materiału (app/keystatic/panel/materialy/warsztat/OpisMarkdoc.tsx)
// potrzebuje kontekstu konfiguracji, którego @keystatic/core nie eksportuje oficjalnie. Szukamy go w plikach paczki przy budowie;
// nazwy plików i eksportów zmieniają się z wersją. Gdy go nie ma – ekran pokazuje zwykłe pole tekstowe, a test (npm test) to zgłasza.
import fs from 'node:fs'
import path from 'node:path'

const KATALOG = 'node_modules/@keystatic/core/dist'
/** Plik z kontekstem (wersja dla przeglądarki) i nazwa eksportu albo null. */
export function kontekstKeystatic(korzen = process.cwd()) {
    let pliki = []
    try { pliki = fs.readdirSync(path.join(korzen, KATALOG)) } catch { return null }
    for (const p of pliki.filter((x) => /^index-[0-9a-f]+\.js$/.test(x))) {
        const m = /\bConfigContext as (\w+)\b/.exec(fs.readFileSync(path.join(korzen, KATALOG, p), 'utf8'))
        if (m) return { plik: `./${KATALOG}/${p}`, nazwa: m[1] }
    }
    return null
}
