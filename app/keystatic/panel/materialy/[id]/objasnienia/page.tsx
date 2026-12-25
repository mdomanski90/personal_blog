import { redirect } from 'next/navigation'

// Dawny adres edytora objaśnień (zakładki przeglądarki, „ostatnio edytowane”) – teraz zakładka na ekranie materiału.
export default async function ObjasnieniaMaterialu({ params }: { params: Promise<{ id: string }> }) {
    redirect(`/keystatic/panel/materialy/${encodeURIComponent((await params).id)}?z=objasnienia`)
}
