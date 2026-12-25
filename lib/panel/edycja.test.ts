import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Edycja, type Szkic, type Zrodla } from './edycja'

type D = { t: string; o: string }
/** serwer w pamięci: pozycja z numerem wersji i szkic */
function serwer(start: D = { t: 'A', o: 'x' }) {
    const s = { dane: start, wersja: 1, szkic: null as Szkic<D, number> | null, siec: true, zapisy: 0, wTrakcie: null as null | (() => void) }
    const z: Zrodla<D, number> = {
        wczytaj: async () => (s.siec ? { ok: true, dane: s.dane, wersja: s.wersja } : { ok: false, blad: 'brak połączenia' }),
        zapisz: async (dane, _b, wersja) => {
            if (!s.siec) return { ok: false, blad: 'brak połączenia' }
            if (wersja !== s.wersja) return { ok: false, konflikt: true, blad: 'konflikt' }
            s.wTrakcie?.(); s.wTrakcie = null
            s.dane = dane; s.wersja++; s.zapisy++
            return { ok: true, dane: s.dane, wersja: s.wersja }
        },
        szkic: {
            wczytaj: async () => s.szkic,
            zapisz: async (x) => { if (!s.siec) return null; s.szkic = { ...x, czas: '2026-12-25T10:00:00Z' }; return s.szkic.czas },
            usun: async () => { s.szkic = null },
        },
    }
    return { s, z }
}
const chwila = (ms = 15) => new Promise((r) => setTimeout(r, ms))
const nowa = async (z: Zrodla<D, number>) => { const e = new Edycja(z, 3, 6); await e.wczytaj(); return e }

test('szkic zapisuje się sam, a czytelnik widzi zmiany dopiero po „zapisz”', async () => {
    const { s, z } = serwer(), e = await nowa(z)
    assert.equal(e.podglad().stan, 'zapisane')
    e.zmien((d) => ({ ...d, t: 'B' }))
    assert.equal(e.podglad().stan, 'zmiany')
    assert.ok(e.grozaStrata())
    await chwila()
    assert.deepEqual([s.dane.t, s.szkic?.dane.t, e.grozaStrata()], ['A', 'B', false])
    assert.equal(await e.zapisz(), true)
    await chwila()
    assert.deepEqual([s.dane.t, s.szkic, e.podglad().stan], ['B', null, 'zapisane'])
})
test('po ponownym otwarciu szkic wraca; cofnięcie wszystkiego usuwa szkic', async () => {
    const { s, z } = serwer(), a = await nowa(z)
    a.zmien((d) => ({ ...d, t: 'B' })); await chwila(); a.zniszcz()
    const e = await nowa(z)
    assert.deepEqual([e.podglad().dane?.t, e.podglad().stan], ['B', 'zmiany'])
    await e.porzuc()
    assert.deepEqual([e.podglad().dane?.t, e.podglad().stan, s.szkic], ['A', 'zapisane', null])
    e.cofnij()
    assert.equal(e.podglad().dane?.t, 'B')
    e.zniszcz()
})
test('cofnij i ponów: pisanie w jednym polu to jeden krok, inne pole – osobny', async () => {
    const { z } = serwer(), e = await nowa(z)
    for (const t of ['Ab', 'Abc', 'Abcd']) e.zmien((d) => ({ ...d, t }), 't')
    e.zmien((d) => ({ ...d, o: 'y' }), 'o')
    e.cofnij(); assert.deepEqual(e.podglad().dane, { t: 'Abcd', o: 'x' })
    e.cofnij(); assert.deepEqual([e.podglad().dane, e.podglad().stan, e.podglad().cofnij], [{ t: 'A', o: 'x' }, 'zapisane', false])
    e.ponow(); e.ponow(); assert.deepEqual([e.podglad().dane, e.podglad().ponow], [{ t: 'Abcd', o: 'y' }, false])
    e.zniszcz()
})
test('przeciąganie: wiele zmian bez kroku, jeden krok „cofnij” po puszczeniu', async () => {
    const { z } = serwer(), e = await nowa(z), przed = e.podglad().dane!
    for (const t of ['1', '2', '3']) e.zmien((d) => ({ ...d, t }), '', false)
    assert.equal(e.podglad().cofnij, false)
    e.zapamietaj(przed)
    assert.deepEqual([e.podglad().dane?.t, e.podglad().cofnij, e.podglad().stan], ['3', true, 'zmiany'])
    e.cofnij()
    assert.deepEqual([e.podglad().dane?.t, e.podglad().stan], ['A', 'zapisane'])
    e.zniszcz()
})
test('bez internetu: zmiany zostają, szkic wysyła się sam po powrocie', async () => {
    const { s, z } = serwer(), e = await nowa(z)
    s.siec = false
    e.zmien((d) => ({ ...d, t: 'B' })); await chwila(5)
    assert.equal(e.podglad().stan, 'offline')
    assert.ok(e.grozaStrata())
    assert.equal(await e.zapisz(), false)
    assert.match(e.podglad().blad, /brak połączenia/)
    s.siec = true; await chwila(30)
    assert.deepEqual([e.podglad().stan, s.szkic?.dane.t], ['zmiany', 'B'])
    e.zniszcz()
})
test('ktoś zapisał inne pole: połączone i zapisane bez pytania, nic nie ginie', async () => {
    const { s, z } = serwer(), e = await nowa(z)
    e.zmien((d) => ({ ...d, t: 'Mój' }))
    s.dane = { t: 'A', o: 'Anny' }; s.wersja = 7
    assert.equal(await e.zapisz(), true)
    assert.deepEqual(s.dane, { t: 'Mój', o: 'Anny' })
    assert.match(e.podglad().komunikat, /Połączono/)
    e.zniszcz()
})
test('ktoś zapisał to samo pole: nic nie nadpisane, wybór w oknie, potem zapis', async () => {
    const { s, z } = serwer(), e = await nowa(z)
    e.zmien((d) => ({ t: 'Mój', o: 'mój' }))
    s.dane = { t: 'Anny', o: 'x' }; s.wersja = 7
    assert.equal(await e.zapisz(), false)
    assert.deepEqual([s.dane.t, e.podglad().stan, e.podglad().roznice.length], ['Anny', 'konflikt', 1])
    assert.equal(await e.zapisz(), false, 'bez rozstrzygnięcia nie zapisuje')
    e.rozstrzygnij(['ich'])
    assert.deepEqual([e.podglad().dane, e.podglad().stan], [{ t: 'Anny', o: 'mój' }, 'zmiany'])
    assert.equal(await e.zapisz(), true)
    assert.deepEqual(s.dane, { t: 'Anny', o: 'mój' })
    e.zniszcz()
})
test('szkic sprzed cudzej zmiany łączy się przy otwarciu; różnice czekają na wybór', async () => {
    const { s, z } = serwer(), a = await nowa(z)
    a.zmien(() => ({ t: 'Mój', o: 'x' })); await chwila(); a.zniszcz()
    s.dane = { t: 'Anny', o: 'nowe' }; s.wersja = 2
    const e = await nowa(z)
    assert.deepEqual([e.podglad().dane, e.podglad().stan], [{ t: 'Mój', o: 'nowe' }, 'konflikt'])
    e.rozstrzygnij(['moje'])
    assert.equal(await e.zapisz(), true)
    assert.deepEqual(s.dane, { t: 'Mój', o: 'nowe' })
    e.zniszcz()
})
test('wpisane w trakcie zapisu nie ginie', async () => {
    const { s, z } = serwer(), e = await nowa(z)
    e.zmien((d) => ({ ...d, t: 'B' }))
    s.wTrakcie = () => e.zmien((d) => ({ ...d, o: 'dopisane' }))
    assert.equal(await e.zapisz(), true)
    assert.deepEqual([s.dane, e.podglad().dane, e.podglad().stan], [{ t: 'B', o: 'x' }, { t: 'B', o: 'dopisane' }, 'zmiany'])
    e.zniszcz()
})
