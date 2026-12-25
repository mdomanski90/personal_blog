import { Suspense } from 'react'
import Warsztat from '../warsztat/Warsztat'

// Warsztat (25.12): jeden ekran materiału – dawniej trzy (formularz Keystatic, strony skanów, objaśnienia na skanach).
export default async function MaterialPanelu({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    return <Suspense><Warsztat key={id} id={id} /></Suspense>
}
