'use client'

import * as React from 'react'
import Komunikat from './components/Komunikat'
import SiteHeader from './components/SiteHeader'

// ERR-04 (audyt nr 3, A3-12): strona, której nie udało się pokazać – po polsku, z menu i wyszukiwarką. Komponent przeglądarki,
// więc bez stopki (czyta treści na serwerze). Pełne odświeżenie zamiast reset(): pomaga też karcie otwartej przed wdrożeniem.
export default function BladStrony({ error }: { error: Error & { digest?: string } }) {
    React.useEffect(() => { document.title = 'coś poszło nie tak · odniepamieci.pl' }, [])
    return (
        <div className="odp">
            <div className="strona-pion space-y-6 w-full">
                <SiteHeader />
                <main id="tresc" tabIndex={-1} className="strona-tresc uklad-kolumna space-y-6 outline-none">
                    <h1 className="tytul-strony">coś poszło nie tak</h1>
                    <Komunikat rodzaj="blad" tytul="nie udało się pokazać tej strony">
                        <p>To błąd po naszej stronie, nie Twój. Odśwież stronę, a jeśli to nie pomoże, spróbuj za kilka minut.</p>
                        <p className="k-kom-akcje">
                            <button type="button" className="k-btn k-btn--s" onClick={() => window.location.reload()}>odśwież stronę</button>
                            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- zwykły odnośnik: po błędzie wczytujemy stronę od nowa */}
                            <a href="/" className="odn">strona główna</a>
                        </p>
                        {error.digest && <p>numer błędu: {error.digest}</p>}
                    </Komunikat>
                </main>
            </div>
        </div>
    )
}
