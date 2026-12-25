import type { Metadata } from 'next'
import { Link } from 'next-view-transitions'
import Komunikat from './components/Komunikat'
import { Strona, TytulStrony } from './components/Uklad'

// ERR-04 (audyt nr 3, A3-12): „nie ma takiej strony” po polsku, z menu i wyszukiwarką. Ten sam ekran dla adresu, którego nie ma,
// i dla pozycji niewidocznej dla czytelnika – zdanie o logowaniu stoi zawsze, więc nie zdradza, że coś tu jest.
export const metadata: Metadata = { title: 'nie ma takiej strony · odniepamieci.pl', robots: { index: false } }

export default function NieMaStrony() {
    return (
        <Strona>
            <TytulStrony>nie ma takiej strony</TytulStrony>
            <Komunikat rodzaj="pusto" tytul="pod tym adresem nic nie ma">
                <p>Adres mógł się zmienić albo ma literówkę. Wpisz w wyszukiwarkę u góry nazwę wsi, nazwisko lub temat.</p>
                <p>Część materiałów widzą tylko zalogowani bliscy – jeśli masz hasło lub konto, <a href="/zaloguj" className="odn">zaloguj się</a>.</p>
                <p className="k-kom-akcje">
                    <Link href="/" className="odn">strona główna</Link>
                    <Link href="/archiwum" className="odn">archiwum</Link>
                    <Link href="/miejsca" className="odn">miejscowości</Link>
                    <Link href="/osoby" className="odn">osoby</Link>
                </p>
            </Komunikat>
        </Strona>
    )
}
