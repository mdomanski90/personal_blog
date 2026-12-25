'use client'

// ERR-04: błąd ekranu panelu – w ramie panelu (menu zostaje), a nie jako strona publiczna.
export default function BladPanelu({ error }: { error: Error & { digest?: string } }) {
    return (
        <>
            <h1>nie udało się pokazać tego ekranu</h1>
            <div className="pn-kom" role="alert">
                <div className="pn-kol">
                    <span>Odśwież stronę. Jeśli błąd wraca, zapisz, co było robione{error.digest ? `, i numer błędu: ${error.digest}` : ''}.</span>
                    <button type="button" className="pn-btn pn-btn-maly pn-samo" onClick={() => window.location.reload()}>odśwież stronę</button>
                </div>
            </div>
        </>
    )
}
