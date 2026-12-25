'use client'

// Łatka 25.12 (audyt nr 3, A3-02): mapa, której nie da się pokazać, nie zabiera całej strony. MapLibre bez WebGL2 (starszy
// komputer, pulpit zdalny, wyłączona akceleracja) zgłasza błąd już przy tworzeniu mapy; tak samo kończy się nieudane pobranie
// kodu mapy (np. karta otwarta przed wdrożeniem). Bez tej granicy Next zastępował stronę ekranem błędu.
import * as React from 'react'
import Komunikat from './Komunikat'

/** Czy błąd oznacza brak WebGL w przeglądarce (treść komunikatu MapLibre). */
export const brakWebgl = (e: unknown): boolean => /webgl/i.test(e instanceof Error ? `${e.name} ${e.message}` : String(e))

export default class BezMapy extends React.Component<{ children: React.ReactNode }, { powod: 'webgl' | 'inny' | null }> {
    state = { powod: null as 'webgl' | 'inny' | null }
    static getDerivedStateFromError(e: unknown) { return { powod: brakWebgl(e) ? 'webgl' as const : 'inny' as const } }
    render() {
        const { powod } = this.state
        if (!powod) return this.props.children
        return (
            <div className="mapa-brak">
                <Komunikat rodzaj="info" tytul={powod === 'webgl' ? 'ta przeglądarka nie pokaże mapy' : 'nie udało się wczytać mapy'}>
                    <p>{powod === 'webgl' ? 'Mapa potrzebuje WebGL2, czyli przyspieszenia grafiki.' : 'Odśwież stronę, żeby spróbować ponownie.'} Reszta strony działa normalnie.</p>
                </Komunikat>
            </div>
        )
    }
}
