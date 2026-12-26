import * as React from 'react'
import { metaKarty } from '@/lib/og/meta'
import type { Metadata } from 'next'
import { Link } from 'next-view-transitions'
import { notFound } from 'next/navigation'
import { biogram, kontekstTresci, lataMaterialu, miejsca, parafie, poziomCzytelnika, powiazania, widoczne, materialy } from '@/lib/archiwum' // PACZKA5_2026
import { naHtml } from '@/lib/markdoc'
import { bezNawiasow } from '@/lib/odnosniki'
import { formatujEdtf } from '@/lib/edtf'
import { obrzadekZdarzenia, stanOsob } from '@/lib/osoby/dane'
import { drzewoHtml } from '@/lib/osoby/drzewo'
import { parametryDrzewa } from '@/lib/osoby/drzewo-adres'
import { adresAncestry, dopiskiPoMezu, lataZycia, nazwaOsoby, OBRZADKI, RODZAJE_ZDARZEN, rokUrodzenia, rokZgonu, sortujZdarzenia, type Cytat, type Obrzadek, type Zdarzenie } from '@/lib/osoby/model'
import { bezpiecznyAdres, materialCytatu, nazwaZrodla } from '@/lib/osoby/cytaty'
import { odmiana } from '@/lib/tekst'
import { pochowkiOsoby } from '@/lib/plany/serwer'
import { numerTekst } from '@/lib/plany/numeracja'
import { logowanieWlaczone } from '@/lib/sesja'
import { zalogowanyTeraz } from '@/lib/konta/straz'
import { opisPokrewienstwa } from '@/lib/kalendarz/pokrewienstwo'
import CopyLinkButton from '../../components/CopyLinkButton'
import Zgloszenie from '../../components/Zgloszenie'
import { Sekcja, Strona, Tresc, TytulStrony } from '../../components/Uklad'
import { wystapieniaKarty } from '@/lib/plany/wystapienia'
import { Czesc, CzescJakCytowac, WierszZglosil, NaglowekKarty, Tabela, W, WierszeWystapien, idCzesci, spisCzesci } from '../../components/Karta'
import { daneCytatu } from '@/lib/cytowanie'
import SpisTresci from '../../components/SpisTresci'
import { PrzyciskDrukuj } from '../../components/Druk'
import Powiazania, { czesciPowiazan } from '../../components/Powiazania'
import { PastylkaOsoby } from '@/app/components/Wzorce'
import DrzewoKarty from '../../components/DrzewoKarty'
import { funkcjeOsoby } from '@/lib/parafie-powiazania'
import { WYZNANIA_PARAFII } from '@/lib/ksiegi'
import { numerKat } from '@/lib/katalog/dane'
import { WierszNrKat } from '../../components/NrKat'
import ListaMaterialow from '../../components/ListaMaterialow'
import { zdjecieOsoby } from '@/lib/powiazania-karty'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
    const { id } = await params
    const s = await stanOsob()
    const o = s.drzewo.osoby.get(id)
    const poziom = await poziomCzytelnika()
    if (!o || !widoczne(s.widocznosc(id), poziom)) return { title: 'osoba · odniepamieci.pl', robots: { index: false } }
    // łatka 21.11: opis podglądu linku – wstęp biogramu (gdy jest), inaczej zdanie o serwisie
    const lead = (await biogram(id, poziom))?.lead
    return { ...metaKarty(`${nazwaOsoby(o)} · osoby · odniepamieci.pl`, nazwaOsoby(o), lead ? bezNawiasow(lead, (await kontekstTresci('publiczne')).rozwiaz) : undefined), robots: s.widocznosc(id) === 'publiczne' ? undefined : { index: false } }
}

function Obrz({ o, wywnioskowany }: { o: Obrzadek; wywnioskowany: boolean }) {
    return (
        <span className={`obrzadek obrzadek-${o}${wywnioskowany ? ' obrzadek--wywnioskowany' : ''}`} title={wywnioskowany ? 'wywnioskowany z wyznania parafii' : undefined}>
            {OBRZADKI[o].nazwa}{wywnioskowany && ' ?'}
        </span>
    )
}

// JW-2: karta osoby z komponentów tabeli karty (Tabela / Czesc / W z Karta.tsx) – jak pozostałe karty.
const Naglowek = Czesc


export default async function KartaOsoby({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ wstecz?: string; naprzod?: string; rodzenstwo?: string }> }) {
    const { id } = await params
    const sp = await searchParams
    const poziom = await poziomCzytelnika()
    const s = await stanOsob()
    const o = s.drzewo.osoby.get(id)
    if (!o) notFound()
    if (!widoczne(s.widocznosc(id), poziom)) {
        return (
            <Strona>
                <TytulStrony sciezka={[{ tekst: 'osoby', href: '/osoby' }]}>dane niedostępne</TytulStrony>
                <p>Karta tej osoby jest widoczna tylko dla zalogowanych bliskich (dane osób urodzonych w ostatnich 100 latach i zmarłych w ostatnich 25 latach nie są publiczne).</p>
                {logowanieWlaczone() && poziom === 'publiczne' && <p><Link href={`/zaloguj?wroc=/osoby/${id}`}>zaloguj się →</Link></p>}
            </Strona>
        )
    }
    const [par, msc, pochowki, bio, siec, kontekst] = await Promise.all([parafie(), miejsca(poziom), pochowkiOsoby(id), biogram(id, poziom), powiazania('osoba', id, poziom), kontekstTresci(poziom)])
    const miejsceId = new Map(msc.map((m) => [m.id, m.nazwa]))
    const rel = s.relacje.get(id) ?? { rodzice: [], malzenstwa: [] }
    const widac = (x?: string) => !!x && s.drzewo.osoby.has(x) && widoczne(s.widocznosc(x), poziom)

    const Osobka = ({ x, rola }: { x?: string; rola?: string }) => {
        if (!x || !s.drzewo.osoby.has(x)) return <span className="text-[var(--tekst-etykieta)]">{rola ? `${rola} nieznany` : 'nieznany'}</span>
        if (!widac(x)) return <span className="osoba-ukryta">widoczne dla zalogowanych</span>
        const p = s.drzewo.osoby.get(x)!
        return <span><PastylkaOsoby href={`/osoby/${p.id}`} plec={p.plec}>{nazwaOsoby(p)}</PastylkaOsoby>{lataZycia(p) && <span className="text-[var(--tekst-opis)]"> {lataZycia(p)}</span>}</span>
    }
    const Miejsce = ({ z }: { z: Zdarzenie }) => {
        if (z.miejsceId && miejsceId.has(z.miejsceId)) return <Link href={`/miejsca/${z.miejsceId}`}>{z.miejsce?.split(',')[0] || miejsceId.get(z.miejsceId)}</Link>
        return <>{z.miejsce}</>
    }

    // zdarzenia osoby i jej śluby (z rodzin) w jednym porządku
    const sluby = rel.malzenstwa.flatMap((f) => f.zdarzenia.map((z) => ({ z, z_kim: f.maz === id ? f.zona : f.maz })))
    const wszystkie = sortujZdarzenia([...o.zdarzenia, ...sluby.map((x) => x.z)])
    const zKim = new Map(sluby.map((x) => [x.z.id, x.z_kim]))
    const obrzadki = new Map(wszystkie.map((z) => [z.id, obrzadekZdarzenia(z, par)]))
    // przebieg obrządku w ciągu życia
    const przebieg: { o: Obrzadek; z: Zdarzenie; w: boolean }[] = []
    for (const z of wszystkie) {
        const ob = obrzadki.get(z.id)
        if (ob && przebieg[przebieg.length - 1]?.o !== ob.obrzadek) przebieg.push({ o: ob.obrzadek, z, w: ob.wywnioskowany })
    }
    const etykietaZdarzenia = (z: Zdarzenie) => (z.rodzaj === 'inne' ? z.nazwa || 'zdarzenie' : RODZAJE_ZDARZEN[z.rodzaj])
    const materialyWszystkie = new Map((await materialy(poziom)).map((m) => [m.id, m]))
    // źródła przy zdarzeniach, których dotyczą (te same źródło i strony – raz)
    const zrodlaZ = (cytaty: Cytat[]) => {
        const m = new Map<string, { tytul: string; adres?: string; strony: Set<string>; linki: Set<string> }>()
        for (const c of cytaty) {
            // warsztat 25.12: materiał z naszego archiwum – tytuł i odnośnik tylko, gdy czytelnik może go widzieć; inaczej nic nie pokazujemy
            const idMat = materialCytatu(c), mat = idMat ? materialyWszystkie.get(idMat) : undefined
            if (idMat && !mat) continue
            const z = c.zrodlo ? s.drzewo.zrodla.get(c.zrodlo) : undefined
            const t = mat?.nazwa ?? nazwaZrodla(z)
            const w = m.get(t) ?? { tytul: t, adres: mat ? `/archiwum/${mat.id}` : undefined, strony: new Set(), linki: new Set() }
            if (c.strona) w.strony.add(c.strona)
            const a = adresAncestry(c.apid)
            if (a) w.linki.add(a)
            const www = bezpiecznyAdres(c.www)
            if (www) w.linki.add(www)
            m.set(t, w)
        }
        return [...m.values()]
    }
    const wierszeZrodel = [
        ...wszystkie.filter((z) => z.cytaty?.length).map((z) => ({ e: etykietaZdarzenia(z), z: zrodlaZ(z.cytaty!) })),
        ...(o.cytaty?.length ? [{ e: 'osoba', z: zrodlaZ(o.cytaty) }] : []),
    ].filter((w) => w.z.length > 0)
    // VIEW-05: liczba pokoleń i rodzeństwo żyją w adresie (?wstecz=&naprzod=&rodzenstwo=1) – pasek nad drzewem zmienia adres
    const html = drzewoHtml(s, id, { ...parametryDrzewa(sp), wTabeli: true, idFigury: 'drzewo-osoby' }, poziom)
    const tytul = nazwaOsoby(o)
    const rodzenstwo = rel.rodzice.flatMap((f) => f.dzieci).filter((c) => c !== id)
    const ileDzieci = rel.malzenstwa.reduce((a, f) => a + f.dzieci.length, 0)
    const etMalz = o.plec === 'K' ? 'mąż' : o.plec === 'M' ? 'żona' : 'małżonek'
    const podsumowanieRodziny = [
        rel.rodzice.length ? 'rodzice' : '',
        rodzenstwo.length ? odmiana(rodzenstwo.length, ['rodzeństwo', 'rodzeństwa', 'rodzeństwa']).replace(/^1 rodzeństwo$/, 'brat lub siostra') : '',
        rel.malzenstwa.length ? (rel.malzenstwa.length > 1 ? `${rel.malzenstwa.length} małżeństwa` : etMalz) : '',
        ileDzieci ? odmiana(ileDzieci, ['dziecko', 'dzieci', 'dzieci']) : '',
    ].filter(Boolean).join(' · ')
    const podpisPortretu = o.portret && [o.portret.podpis, o.portret.zrodlo && `źródło: ${o.portret.zrodlo}`].filter(Boolean).join(' · ')
    const nrKat = numerKat('osoba', id)
    const materialyOsoby = (await materialy(poziom)).filter((m) => m.osobyIds.includes(id))
    const wyst = await wystapieniaKarty('osoba', id)
    const funkcje = funkcjeOsoby(id, par)
    // prośba o zdjęcie tylko dla osób żyjących po 1900 r. (decyzja 16.11): ur. albo zm. po 1900 albo bez dat
    const po1900 = (rokZgonu(o) ?? rokUrodzenia(o) ?? 1901) > 1900
    // PK (uwaga 18.11): nazwisko po mężu pod tytułem, jak w wynikach wyszukiwania („Kowalska (Kowalski)”) – także gdy karta męża
    // jest niewidoczna (decyzja P2 17.11: ukryta jest jego karta, nie nazwisko żony); bez odnośnika
    const poMezu = dopiskiPoMezu(s.drzewo, o)
    const podstawowe = [
        lataZycia(o),
        poMezu.length > 0 && `po mężu: ${poMezu.join(', ')}`,
        o.przydomek && `${o.plec === 'K' ? 'zwana' : o.plec === 'M' ? 'zwany' : 'zwany(-a)'} „${o.przydomek}”`,
        o.inneNazwiska?.length && `${o.plec === 'K' ? 'z domu / także' : 'także'}: ${o.inneNazwiska.join(', ')}`,
    ].filter(Boolean).join(' · ')
    // 26.12: pokrewieństwo liczone od osoby przypisanej do konta (panel → konta i dostęp). Tylko dla zalogowanego konta, które widzi też
    // kartę tej osoby; przy wspólnym haśle nie wiadomo, kto patrzy, więc nic nie pokazujemy
    const mojaOsoba = poziom === 'publiczne' ? undefined : (await zalogowanyTeraz())?.konto.osoba
    const kimJest = mojaOsoba && widac(mojaOsoba) ? opisPokrewienstwa({ osoby: s.drzewo.osoby, relacje: s.relacje }, mojaOsoba, id) : null
    const pokrewienstwo = kimJest && `pokrewieństwo: ${kimJest} (względem: ${nazwaOsoby(s.drzewo.osoby.get(mojaOsoba!)!)})`
    const spis = spisCzesci([(bio?.tresc || bio?.lead) && 'biogram', 'życie', 'rodzina', html && 'drzewo', o.notatki && poziom !== 'publiczne' && 'notatki', materialyOsoby.length > 0 && 'zdjęcia i materiały', ...czesciPowiazan(siec), 'jak cytować', wierszeZrodel.length > 0 && 'źródła'], { wstep: !!bio?.lead, wstepTo: 'biogram' })
    // decyzja 22.11: bez portretu – fotografia z archiwum przypięta do osoby (najstarsza); prośba o zdjęcie tylko, gdy nie ma żadnej
    const zdjArch = o.portret ? null : zdjecieOsoby(materialyOsoby, lataMaterialu)
    const prosbaOZdjecie = !o.portret && !zdjArch && po1900
    const portret = o.portret ? (
        <figure className="osoba-portret">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/pliki/osoby/${id}/${o.portret.plik}?w=480`} alt={`${tytul}${o.portret.podpis ? ` – ${o.portret.podpis}` : ''}`} />
            {podpisPortretu && <figcaption>{podpisPortretu}</figcaption>}
        </figure>
    ) : zdjArch ? (
        <figure className="osoba-portret">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${zdjArch.adres}?w=480`} alt={`${zdjArch.material.nazwa} – fotografia z archiwum`} />
            <figcaption><Link href={`/archiwum/${zdjArch.material.id}`} className="odn">{zdjArch.material.nazwa}</Link>{zdjArch.material.czas && `, ${formatujEdtf(zdjArch.material.czas)}`} · <a href={`#${idCzesci('zdjęcia i materiały')}`} className="odn">wszystkie ({materialyOsoby.length}) ↓</a></figcaption>
        </figure>
    ) : prosbaOZdjecie ? (
        // bez zdjęcia: puste pole z prośbą – może ktoś z rodziny ma fotografię
        <div className="osoba-bez-zdjecia">
            <span className="osoba-bez-zdjecia-napis">brak zdjęcia</span>
            <span className="osoba-bez-zdjecia-prosba">Masz zdjęcie tej osoby i chcesz je udostępnić?</span>
            <Zgloszenie rodzaj="material" adres={`/osoby/${id}`} tytul={`zdjęcie: ${tytul}`} etykieta="skontaktuj się" podpowiedz="Jakie to zdjęcie (kto na nim jest, z którego mniej więcej roku, skąd pochodzi)? Odezwę się i umówimy, jak je przekazać – oryginał zostaje u Ciebie." />
        </div>
    ) : undefined
    const naglowek = (
        <NaglowekKarty sciezka={[]} tytul={tytul} linia={podstawowe || pokrewienstwo ? [podstawowe, pokrewienstwo].filter((x): x is string => !!x) : undefined} lead={bio?.lead ? bezNawiasow(bio.lead, kontekst.rozwiaz) : undefined} wstepTo="biogram">
            {o.inneZapisy?.length ? <p className="m-0 tekst-opis-maly text-[var(--tekst-opis)]">w źródłach także: {o.inneZapisy.join(' · ')}</p> : null}
            {prosbaOZdjecie && (
                // na wąskim ekranie zamiast pola „brak zdjęcia” – krótka prośba (pole wypychałoby dane w dół)
                <p className="osoba-bez-zdjecia-krotko">Masz zdjęcie tej osoby? <Zgloszenie rodzaj="material" wariant="link" etykieta="skontaktuj się" adres={`/osoby/${id}`} tytul={`zdjęcie: ${tytul}`} podpowiedz="Jakie to zdjęcie (kto na nim jest, z którego mniej więcej roku, skąd pochodzi)? Odezwę się i umówimy, jak je przekazać – oryginał zostaje u Ciebie." /></p>
            )}
        </NaglowekKarty>
    )

    // JW-2 (makiety v2): podstawowe → biogram → życie, rodzina → drzewo w tabeli → materiały archiwalne → źródła; okruszki wspólne
    return (
        <Strona uklad="karta" nrKat={nrKat} sciezka={[{ tekst: 'osoby', href: '/osoby' }]} akcje={<><CopyLinkButton sciezka={`/osoby/${id}`} /><PrzyciskDrukuj /></>} naglowek={naglowek} bok={portret} spis={<SpisTresci pozycje={spis} />}>
            {bio?.tresc && (
                // zasada „wstęp” (17.11): pozycja „biogram” prowadzi do początku biogramu – tekstu nad tabelą, gdy jest
                <Sekcja tytul="biogram" id={bio.lead ? undefined : idCzesci('biogram')}>
                    <Tresc html={naHtml(bio.tresc, kontekst)} pusta={null} />
                </Sekcja>
            )}

            <Tabela etykieta={`${tytul} – dane`}>
                <Naglowek tytul="życie">
                    {przebieg.length > 1 && <>obrządek {przebieg.map((p, i) => <span key={i}>{i > 0 && ' → '}<Obrz o={p.o} wywnioskowany={p.w} /></span>)}</>}
                </Naglowek>
                <WierszNrKat nr={nrKat} />
                {wszystkie.map((z) => {
                    const ob = obrzadki.get(z.id)
                    return (
                        <React.Fragment key={z.id}>
                        <W e={etykietaZdarzenia(z)}>
                            <span className="flex flex-col gap-0.5">
                                <span>
                                    {z.data ? formatujEdtf(z.data) : z.dataTekst}
                                    {z.miejsce && <>{(z.data || z.dataTekst) && ', '}<Miejsce z={z} /></>}
                                    {zKim.get(z.id) && <> · z: <Osobka x={zKim.get(z.id)} /></>}
                                    {ob && <> <Obrz o={ob.obrzadek} wywnioskowany={ob.wywnioskowany} /></>}
                                </span>
                                {z.opis && <span className="ot-drobne whitespace-pre-line">{z.opis}</span>}
                            </span>
                        </W>
                        {/* PPL-08 (P3): chrzestni jako osobny wiersz tabeli karty – pastylki wyrównane do kolumny wartości, jak „rodzice” */}
                        {z.chrzestni?.length ? (
                            <W e="chrzestni">
                                <span className="ot-osoby">{z.chrzestni.map((c, i) => (c.osoba && s.drzewo.osoby.has(c.osoba) ? <Osobka key={i} x={c.osoba} /> : <span key={i}>{c.tekst}</span>))}</span>
                            </W>
                        ) : null}
                        </React.Fragment>
                    )
                })}
                {pochowki.map((g) => (
                    <W key={`${g.slug}/${g.elementId}`} e="grób">
                        <span className="ot-grob">
                            <span className="flex flex-col gap-1">
                                <Link href={`/plany/${g.slug}?grob=${encodeURIComponent(g.elementId)}`}>{g.tytul}</Link>
                                <span className="ot-drobne">{g.numer ? `${numerTekst(g.numer)} · ` : ''}<Link href={`/plany/${g.slug}?grob=${encodeURIComponent(g.elementId)}`}>pokaż na planie →</Link></span>
                            </span>
                            {g.zdjecie && (
                                <Link href={`/plany/${g.slug}?grob=${encodeURIComponent(g.elementId)}`} title="zdjęcie grobu – pokaż na planie">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={`${g.zdjecie}?w=480`} alt={`grób: ${tytul}`} loading="lazy" decoding="async" />
                                </Link>
                            )}
                        </span>
                    </W>
                ))}
                {/* PPL-04/05, PAR-06 (P3): funkcje w instytucjach – odnośnik zwrotny; wyznanie należy do instytucji, nie do osoby */}
                {funkcje.length > 0 && (
                    <W e={funkcje.length > 1 ? 'funkcje' : 'funkcja'}>
                        <span className="flex flex-col gap-0.5">
                            {funkcje.map((f, i) => (
                                <span key={i}>
                                    {f.rola && <>{f.rola} · </>}<Link href={`/parafie/${f.instytucja.id}`} className="odn">{f.instytucja.nazwa}</Link>
                                    {WYZNANIA_PARAFII[f.instytucja.wyznanie] && <span className="text-[var(--tekst-opis)]"> ({WYZNANIA_PARAFII[f.instytucja.wyznanie]})</span>}
                                    {f.okres && <> · {f.okres}</>}
                                    {f.zrodlo && <span className="ot-drobne"> · źródło: {f.zrodlo}</span>}
                                </span>
                            ))}
                        </span>
                    </W>
                )}
                <WierszZglosil v={o.zglosil} />
                {wszystkie.length === 0 && !pochowki.length && !funkcje.length && <W e="—"><span className="text-[var(--tekst-etykieta)]">brak dat i miejsc</span></W>}

                <Naglowek tytul="rodzina">{podsumowanieRodziny}</Naglowek>
                {rel.rodzice.map((f) => (
                    <W key={f.id} e="rodzice"><span className="ot-osoby"><Osobka x={f.maz} rola="ojciec" /><Osobka x={f.zona} rola="matka" /></span></W>
                ))}
                {rodzenstwo.length > 0 && <W e="rodzeństwo"><span className="ot-osoby">{rodzenstwo.map((c) => <Osobka key={c} x={c} />)}</span></W>}
                {rel.malzenstwa.map((f, i) => {
                    const mz = f.maz === id ? f.zona : f.maz
                    const nr = rel.malzenstwa.length > 1 ? ` (${i + 1}°)` : ''
                    const slub = f.zdarzenia.find((z) => z.rodzaj === 'slub' && z.data)?.data
                    return (
                        <React.Fragment key={f.id}>
                            {mz && <W e={`${etMalz}${nr}`}><span><Osobka x={mz} />{slub && <span className="text-[var(--tekst-opis)]"> · ślub {formatujEdtf(slub)}</span>}</span></W>}
                            {f.dzieci.length > 0 && <W e={`dzieci${nr}`}><span className="ot-osoby">{f.dzieci.map((c) => <Osobka key={c} x={c} />)}</span></W>}
                        </React.Fragment>
                    )
                })}
                {rel.rodzice.length + rel.malzenstwa.length === 0 && <W e="—"><span className="text-[var(--tekst-etykieta)]">rodzina nie została jeszcze wpisana</span></W>}

                {html && (
                    <>
                        {/* PK (decyzja 18.11): z karty osoby do całego drzewa z tą osobą w środku */}
                        <Naglowek tytul="drzewo"><Link href={`/osoby/drzewo?od=${encodeURIComponent(id)}`} className="odn">całe drzewo →</Link></Naglowek>
                        <DrzewoKarty html={html} />
                    </>
                )}

                {o.notatki && poziom !== 'publiczne' && (
                    <>
                        <Naglowek tytul="notatki">tylko dla zalogowanych</Naglowek>
                        <W e="notatki"><span className="whitespace-pre-line">{o.notatki}</span></W>
                    </>
                )}

            </Tabela>
            {/* decyzja 22.11: zdjęcia i materiały osoby – siatka miniatur pod tabelą (wzorzec „materiały w zbiorze”; karty nie zagnieżdżamy w tabeli) */}
            {materialyOsoby.length > 0 && (
                <Sekcja tytul="zdjęcia i materiały" id={idCzesci('zdjęcia i materiały')}>
                    <ListaMaterialow materialy={materialyOsoby} />
                </Sekcja>
            )}
            <Tabela etykieta={`${tytul} – powiązania, jak cytować i źródła`}>
                {/* PH2: na planach i skanach (powiązania elementów i objaśnień) */}
                {(wyst.plany.length > 0 || wyst.skany.length > 0) && (
                    <>
                        <Naglowek tytul="na planach i skanach">{wyst.plany.length + wyst.skany.length}</Naglowek>
                        <WierszeWystapien w={wyst} />
                    </>
                )}

                {/* makieta wpisu 17.11 (P3): powiązania jak na pozostałych kartach – części tabeli przed „jak cytować” */}
                <Powiazania dane={siec} />
                <CzescJakCytowac plik={id} dane={daneCytatu({ tytul: lataZycia(o) ? `${tytul} (${lataZycia(o)})` : tytul, sciezka: `/osoby/${id}`, nrKat, rodzaj: 'osoba' })} />
                {wierszeZrodel.length > 0 && (
                    <>
                        <Naglowek tytul="źródła">{odmiana(new Set(wierszeZrodel.flatMap((w) => w.z.map((x) => x.tytul))).size, ['źródło', 'źródła', 'źródeł'])}</Naglowek>
                        {wierszeZrodel.map((w, i) => (
                            <W key={i} e={w.e}>
                                <span className="flex flex-col gap-0.5">
                                    {w.z.map((z) => (
                                        <span key={z.tytul}>
                                            {z.adres ? <Link href={z.adres} className="odn">{z.tytul}</Link> : z.tytul}
                                            {z.strony.size > 0 && <span className="text-[var(--tekst-opis)]"> – {[...z.strony].join('; ')}</span>}
                                            {[...z.linki].map((l, j) => <span key={l}> · <a href={l} target="_blank" rel="noreferrer">{l.includes('ancestry.com') ? 'rekord w Ancestry' : `link ${j + 1}`} ↗</a></span>)}
                                        </span>
                                    ))}
                                </span>
                            </W>
                        ))}
                    </>
                )}

            </Tabela>

            <Zgloszenie rodzaj="poprawka" adres={`/osoby/${id}`} tytul={tytul} />
        </Strona>
    )
}
