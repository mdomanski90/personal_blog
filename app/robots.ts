import type { MetadataRoute } from 'next'

// PD-19 (P5): roboty – bez panelu, API, logowania, wyszukiwarki i stron do druku. Bez mapy strony (decyzja P5 – na razie
// niepotrzebna; pozycje niepubliczne i tak dają czytelnikowi anonimowemu 404, a karty niepubliczne mają „noindex”).
// Łatka 05.12 (504 na VPS – roboty Google chodziły po /osoby/drzewo?od=… i kartach z ?wstecz=): bez „całego drzewa”
// (po jednym adresie na każdą osobę, treść jest na kartach osób) i bez wariantów drzewa na karcie osoby (te same karty
// z innym zakresem pokoleń). Karty osób bez parametrów zostają dla robotów.
export const ZAKAZANE_DLA_ROBOTOW = [
    '/keystatic', '/api/', '/zaloguj', '/szukaj', '/druk/', '/k/',
    '/osoby/drzewo$', '/osoby/drzewo?', '/*?*wstecz=', '/*?*naprzod=', '/*?*rodzenstwo=', '/*?*rozwin=', '/*?*boczni=',
]
export default function robots(): MetadataRoute.Robots {
    return { rules: [{ userAgent: '*', disallow: ZAKAZANE_DLA_ROBOTOW }] }
}
