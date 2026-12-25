// Łatka spójności (25.12): polskie napisy tam, gdzie Keystatic (0.6.10) nie ma tłumaczenia – są wpisane na stałe w jego kodzie.
// Czysta logika: cały napis (po przycięciu) → polski napis. Podmianą w przeglądarce zajmuje się app/keystatic/PolskiKeystatic.tsx.
// Test (keystatic-pl.test.ts) sprawdza, że te napisy nadal są w zainstalowanym Keystatic – po aktualizacji pokaże, co się zmieniło.

export const NAPISY: Record<string, string> = {
    // pasek i zapis
    'Unsaved': 'niezapisane zmiany', 'Create': 'Zapisz', 'Changed': 'zmienione', 'Reset changes': 'Cofnij niezapisane zmiany', 'Reset': 'Cofnij zmiany', 'Options': 'Opcje',
    'Delete entry…': 'Usuń…', 'Delete entry': 'Usunąć pozycję?', 'Are you sure? This action cannot be undone.': 'Pozycja trafi do kosza w panelu – można ją stamtąd przywrócić.',
    'Yes, delete': 'Tak, usuń', 'Copy entry': 'Kopiuj całą pozycję', 'Paste entry': 'Wklej skopiowaną pozycję', 'Duplicate entry…': 'Utwórz kopię…', 'Duplicate entry': 'Utwórz kopię',
    'Save and duplicate entry': 'Zapisać i utworzyć kopię?', 'Save and duplicate': 'Zapisz i utwórz kopię',
    'You have unsaved changes. Save this entry to duplicate it.': 'Ta pozycja ma niezapisane zmiany. Zapisz ją, żeby utworzyć kopię.',
    'Preview': 'Zobacz na stronie', 'Saving changes': 'Zapisuję zmiany', 'Creating entry': 'Tworzę pozycję',
    'Other changes have been made to this entry since the draft. You may want to discard the draft changes.': 'Od tego czasu pozycja zmieniła się na serwerze – sprawdź, czy chcesz zostawić te zmiany.',
    'Entry created': 'Utworzono.', 'Entry pasted': 'Wklejono.', 'Undo': 'Cofnij', 'Entry not found in clipboard': 'W schowku nie ma skopiowanej pozycji.',
    'Failed to paste because clipboard access was denied': 'Nie udało się wkleić – przeglądarka nie dała dostępu do schowka.', 'Failed to read clipboard': 'Nie udało się odczytać schowka.',
    'Uploading image…': 'Wysyłam obraz…', 'Image uploaded': 'Obraz wysłany.',
    // listy i pola
    'Entry not found.': 'Nie ma takiej pozycji.', 'Not found': 'Nie znaleziono', 'Unable to load collection': 'Nie udało się wczytać listy', 'Loading Entries': 'Wczytuję listę', 'Loading Item': 'Wczytuję pozycję',
    'Empty collection': 'Nie ma jeszcze pozycji', 'Create the first entry': 'Utwórz pierwszą pozycję', 'No results': 'Brak wyników', 'No results…': 'Brak wyników',
    'Empty list': 'Lista jest pusta', 'Add the first item to see it here.': 'Dodaj pierwszą pozycję.', 'Add item': 'Dodaj pozycję', 'Edit item': 'Edytuj pozycję', 'Add': 'Dodaj', 'Edit': 'Edytuj',
    'Remove': 'Usuń', 'Done': 'Gotowe', 'Cancel': 'Anuluj', 'Insert': 'Wstaw', 'No items selected…': 'Nic nie wybrano', 'Status': 'Stan', 'Slug': 'Identyfikator',
    'Contains invalid fields. Please edit.': 'Są tu błędne pola – popraw je.', 'Regenerate': 'Utwórz z nazwy', 'regenerate': 'utwórz z nazwy (identyfikator)',
    'Choose file': 'Wybierz plik', 'File name': 'Nazwa pliku', 'Filename': 'Nazwa pliku', 'Alt text': 'Opis obrazu (dla niewidomych)', 'Image details': 'Szczegóły obrazu', 'Title': 'Tytuł',
    'show search': 'pokaż szukanie', 'theme': 'motyw', 'Open app navigation': 'otwórz menu', 'Resize': 'zmień szerokość',
    // edytor tekstu
    'Paragraph': 'Zwykły tekst', 'Heading 1': 'Nagłówek 1', 'Heading 2': 'Nagłówek 2', 'Heading 3': 'Nagłówek 3', 'Heading 4': 'Nagłówek 4', 'Heading 5': 'Nagłówek 5', 'Heading 6': 'Nagłówek 6',
    'Text block': 'Rodzaj akapitu', 'Text formatting': 'Wygląd tekstu', 'Formatting options': 'Formatowanie', 'Lists': 'Listy', 'Blocks': 'Wstawki', 'Insert menu': 'Wstaw', 'Insert block': 'Wstaw blok',
    'Bold': 'Pogrubienie', 'Italic': 'Kursywa', 'Strikethrough': 'Przekreślenie', 'Code': 'Kod', 'Clear formatting': 'Usuń formatowanie', 'Link': 'Odnośnik', 'Unlink': 'Usuń odnośnik',
    'Bullet list': 'Lista punktowana', 'Numbered list': 'Lista numerowana', 'Bullet List': 'Lista punktowana', 'Numbered List': 'Lista numerowana', 'Ordered list': 'Lista numerowana', 'All selected': 'Wybrano wszystkie', 'Quote': 'Cytat', 'Blockquote': 'Cytat',
    'Code block': 'Blok kodu', 'Divider': 'Linia pozioma', 'Image': 'Obraz', 'Table': 'Tabela', 'Header row': 'Wiersz nagłówka', 'Cell options': 'Opcje komórki',
    'Use this for a top level heading': 'Największy nagłówek', 'Use this for key sections': 'Główne części tekstu', 'Use this for sub-sections': 'Podrozdziały', 'Use this for deep headings': 'Mniejsze nagłówki',
    'Use this for grouping list items': 'Nagłówek grupy pozycji', 'Use this for low-level headings': 'Najmniejszy nagłówek',
    'Insert a quote or citation': 'Wyróżniony cytat', 'Insert an image': 'Obraz w tekście', 'Insert an unordered list': 'Lista z punktami', 'Insert an ordered list': 'Lista z numerami', 'Insert a table': 'Tabela',
    'Display code with syntax highlighting': 'Fragment kodu', 'A horizontal line to separate content': 'Oddziela części tekstu',
    'Start writing or press "/" for commands…': 'Zacznij pisać albo wpisz „/”, żeby coś wstawić…', 'Start writing or press "/" for commands...': 'Zacznij pisać albo wpisz „/”, żeby coś wstawić…',
}

/** Napisy z nazwą pola albo liczbą w środku. */
const WZORY: [RegExp, (m: RegExpMatchArray) => string][] = [
    [/^(.+) (?:is required|must not be empty)$/, (m) => `„${m[1]}” – uzupełnij to pole`],
    [/^(.+) must be at least (\d+) characters long$/, (m) => `„${m[1]}” – co najmniej ${m[2]} zn.`],
    [/^(.+) must be no longer than (\d+) characters$/, (m) => `„${m[1]}” – najwyżej ${m[2]} zn.`],
    [/^(.+) must be at least (-?[\d.]+)$/, (m) => `„${m[1]}” – co najmniej ${m[2]}`],
    [/^(.+) must be at most (-?[\d.]+)$/, (m) => `„${m[1]}” – najwyżej ${m[2]}`],
    [/^(.+) must be a whole number$/, (m) => `„${m[1]}” – liczba całkowita`],
    [/^(.+) must be unique$/, (m) => `„${m[1]}” – taki już jest, wpisz inny`],
    [/^(.+) must not contain slashes$/, (m) => `„${m[1]}” – bez ukośników`],
    [/^(.+) must not start or end with spaces$/, (m) => `„${m[1]}” – bez spacji na początku i końcu`],
]

/** Polski napis albo null (nie ma czego zmieniać). Odstępy na brzegach zostają. */
export function poPolsku(tekst: string): string | null {
    const t = tekst.trim()
    if (!t) return null
    let w: string | undefined = Object.hasOwn(NAPISY, t) ? NAPISY[t] : undefined
    if (w === undefined) for (const [r, f] of WZORY) { const m = t.match(r); if (m) { w = f(m); break } }
    if (w === undefined) return null
    return tekst.replace(t, () => w)
}

/** Komunikat „Restored draft from <czas>.” składa się z trzech osobnych tekstów – początek podmieniany osobno (kropka zostaje). */
export const POCZATEK_SZKICU: [string, string] = ['Restored draft from ', 'Wróciły Twoje niezapisane zmiany, zapamiętane ']
