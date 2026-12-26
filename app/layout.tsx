import type { Metadata } from 'next'
import { JetBrains_Mono } from 'next/font/google'
import './globals.css'
import { ThemeProvider } from './providers/ThemeProvider'
import { ViewTransitions } from 'next-view-transitions'
import TrybEkranu from './components/TrybEkranu'

const jetbrainsMono = JetBrains_Mono({
    subsets: ['latin'],
    weight: ['400', '500', '700'],
    variable: '--font-jetbrains',
})

export const metadata: Metadata = {
    metadataBase: new URL('https://odniepamieci.pl'),
    title: 'odniepamieci.pl',
    description: 'Społeczne archiwum pamięci lokalnej: wsie wokół Olszanki i Łosic – dokumenty, zdjęcia, wspomnienia, ludzie i miejsca.',
    openGraph: { siteName: 'odniepamieci.pl', locale: 'pl_PL', type: 'website' },
    twitter: { card: 'summary_large_image' },
}

export default function RootLayout({
                                       children,
                                   }: Readonly<{
    children: React.ReactNode
}>) {
    return (
        <ViewTransitions>
            <html lang="pl" suppressHydrationWarning className={`${jetbrainsMono.className} ${jetbrainsMono.variable}`}>
            <head>
                {/* Ustawienie koloru z panelu; dynamiczny CSS bez przebudowy aplikacji. */}
                <link rel="stylesheet" href="/api/wyglad.css" />
                {/* emblemat rysuje się tylko przy pierwszym wejściu w danej sesji karty (przed malowaniem strony, bez mignięcia) */}
                <script dangerouslySetInnerHTML={{ __html: "try{if(sessionStorage.getItem('emblemat'))document.documentElement.dataset.emblemat='1'}catch(e){}" }} />
                {/* domowy tablet (lib/ekran.ts): krótszy nagłówek od pierwszego malowania, bez przeskoku */}
                <script dangerouslySetInnerHTML={{ __html: "try{if(/[?&]ekran=1(&|$)/.test(location.search)||sessionStorage.getItem('odp-ekran'))document.documentElement.dataset.ekran='1'}catch(e){}" }} />
            </head>
            <body>
            <ThemeProvider
                attribute="class"
                defaultTheme="system"
                enableSystem
                disableTransitionOnChange
            >
                {children}
                <TrybEkranu />
            </ThemeProvider>

            </body>
            </html>
        </ViewTransitions>
    )
}
