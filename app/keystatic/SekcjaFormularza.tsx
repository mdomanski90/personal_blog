'use client'
// Łatka spójności (25.12): nagłówek sekcji w formularzu Keystatic (lib/panel/sekcje.ts). Spis obok formularza czyta [data-sekcja].
import * as React from 'react'

export function NaglowekSekcji({ nazwa }: { nazwa: string }) {
    return <h2 className="ks-sekcja" data-sekcja={nazwa} tabIndex={-1}>{nazwa}</h2>
}
