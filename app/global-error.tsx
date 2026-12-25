'use client'

import './globals.css'

// ERR-04: ostatnia zapora – błąd w samym układzie strony (app/layout.tsx). Zastępuje cały dokument, więc bez nagłówka i motywu.
export default function BladUkladu() {
    return (
        <html lang="pl">
            <head><title>coś poszło nie tak · odniepamieci.pl</title></head>
            <body>
                <main className="blad-ukladu">
                    <h1 className="tytul-strony">coś poszło nie tak</h1>
                    <p>Nie udało się pokazać strony odniepamieci.pl. Odśwież ją, a jeśli to nie pomoże, spróbuj za kilka minut.</p>
                    <p><button type="button" className="k-btn" onClick={() => window.location.reload()}>odśwież stronę</button></p>
                </main>
            </body>
        </html>
    )
}
