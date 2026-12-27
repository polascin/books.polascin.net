<?php

// CLI check that catalog matching agrees with assets/js/script.js.
if (php_sapi_name() !== 'cli') {
    http_response_code(403);
    exit('Forbidden');
}

require_once __DIR__ . '/../../includes/functions.php';

$failures = 0;

function expectSame(string $label, mixed $actual, mixed $expected): void
{
    global $failures;
    if ($actual !== $expected) {
        fwrite(STDERR, $label . " expected " . var_export($expected, true) . " got " . var_export($actual, true) . "\n");
        $failures++;
    }
}

$book = [
    'title' => 'Vital Algorithm',
    'author' => 'Walter Kyo Csoelle',
    'isbn' => '978-1-234-56789-0',
    'category' => 'Medical Fiction',
    'language' => 'English',
];

expectSame('empty query', catalogBookMatches($book, '', '', ''), true);
expectSame('padded title', catalogBookMatches($book, '  vital  ', '', ''), true);
expectSame('nbsp padded', catalogBookMatches($book, "\u{00A0}vital\u{00A0}", '', ''), true);
expectSame('spaces only', catalogBookMatches($book, '   ', '', ''), true);
expectSame('nbsp only', catalogBookMatches($book, "\u{00A0}\u{00A0}", '', ''), true);
expectSame('title', catalogBookMatches($book, 'vital', '', ''), true);
expectSame('author', catalogBookMatches($book, 'csoelle', '', ''), true);
expectSame('isbn spaced', catalogBookMatches($book, '978 1 234 56789 0', '', ''), true);
expectSame('isbn with BOM separator', catalogBookMatches($book, "978\u{FEFF}1234567890", '', ''), true);
expectSame('isbn with non-JS whitespace', catalogBookMatches($book, "978\u{0085}1234567890", '', ''), false);
expectSame('isbn compact', catalogBookMatches($book, '9781234567890', '', ''), true);
expectSame('isbn fragment', catalogBookMatches($book, '978-1-234', '', ''), true);
expectSame('isbn with en dash', catalogBookMatches($book, "978\u{2013}1234567890", '', ''), true);
expectSame('isbn with non-breaking hyphen', catalogBookMatches($book, "978\u{2011}1\u{2011}234", '', ''), true);
expectSame('isbn with soft hyphen', catalogBookMatches($book, "978\u{00AD}1234567890", '', ''), true);
expectSame('isbn with minus', catalogBookMatches($book, "978\u{2212}1234567890", '', ''), true);
expectSame('isbn with fullwidth hyphen', catalogBookMatches($book, "978\u{FF0D}1234567890", '', ''), true);
$dashedIsbn = $book;
$dashedIsbn['isbn'] = "978\u{2013}1\u{2013}234\u{2013}56789\u{2013}0";
expectSame('stored unicode dashes', catalogBookMatches($dashedIsbn, '9781234567890', '', ''), true);
expectSame('category case', catalogBookMatches($book, '', 'medical fiction', ''), true);
expectSame('category miss', catalogBookMatches($book, '', 'Poetry', ''), false);
expectSame('language miss', catalogBookMatches($book, 'vital', '', 'German'), false);
expectSame('combined', catalogBookMatches($book, 'vital', 'Medical Fiction', 'English'), true);
expectSame('hyphens only', catalogBookMatches($book, '---', '', ''), false);
expectSame('dashes only', catalogBookMatches($book, "\u{2013}\u{2014}\u{2212}", '', ''), false);
expectSame('soft hyphen only', catalogBookMatches($book, "\u{00AD}", '', ''), false);
expectSame('missing isbn', catalogBookMatches(['title' => 'Notes'], 'notes', '', ''), true);
expectSame('canonical', catalogCanonicalChoice(['Academic Paper', 'Fiction'], 'academic paper'), 'Academic Paper');
expectSame('unknown choice', catalogCanonicalChoice(['Fiction'], 'Nope'), '');

$_GET = ['q' => ['bad'], 'category' => '  Academic  '];
expectSame('array query', catalogRequestText('q', 200), '');
expectSame('trimmed category', catalogRequestText('category', 100), 'Academic');

$_GET = ['q' => "\u{00A0}vital\u{00A0}"];
expectSame('nbsp request', catalogRequestText('q', 200), 'vital');

expectSame('lang sk', catalogLanguageCode('Slovak'), 'sk');
expectSame('lang de', catalogLanguageCode(' german '), 'de');
expectSame('lang it', catalogLanguageCode('Italian'), 'it');
expectSame('lang en', catalogLanguageCode('English'), 'en');
expectSame('lang unknown', catalogLanguageCode('Latin'), '');
expectSame('lang missing', catalogLanguageCode(''), '');

expectSame('local link', safeUrl('/catalog#book-2'), '/catalog#book-2');
expectSame('escaped link', safeUrl('https://example.test/?a=1&b=2'), 'https://example.test/?a=1&amp;b=2');
expectSame('relative link must start at site root', safeUrl('catalog'), '#');
expectSame('literal spaces are invalid in URLs', safeUrl('/book title'), '#');
expectSame('Windows path separator is invalid in URLs', safeUrl('/books' . chr(92) . 'index'), '#');
expectSame('literal controls are invalid in URLs', safeUrl("/book\tindex"), '#');
expectSame('encoded spaces remain valid', safeUrl('/book%20title'), '/book%20title');
expectSame('userinfo hides the host', safeUrl('https://books.polascin.net@evil.test'), '#');
expectSame('empty userinfo hides the host', safeUrl('https://@evil.test'), '#');
expectSame('password userinfo hides the host', safeUrl('https://user:secret@evil.test'), '#');
expectSame('at sign in the path stays', safeUrl('https://example.test/path@x'), 'https://example.test/path@x');

$_GET = ['q' => "\xFF"];
expectSame('invalid utf-8', catalogRequestText('q', 200), '');

$_GET = ['q' => str_repeat('á', 50)];
expectSame('character cap', catalogRequestText('q', 20), str_repeat('á', 20));

$_GET = ['q' => str_repeat('🟢', 205)];
expectSame('astral character cap', catalogRequestText('q', 200), str_repeat('🟢', 200));

expectSame('escaped punctuation', esc_html("a<b>&\"'"), 'a&lt;b&gt;&amp;&quot;&#039;');
expectSame('invalid byte keeps neighbours', esc_html("ok\xFFtitle"), "ok\u{FFFD}title");

$excerptWarnings = 0;
set_error_handler(static function () use (&$excerptWarnings): bool {
    $excerptWarnings++;

    return true;
});
expectSame('excerpt invalid utf-8', excerptText("ok\xFFtitle"), '');
restore_error_handler();
expectSame('excerpt invalid utf-8 warning', $excerptWarnings, 0);
expectSame('excerpt apostrophe', excerptText("It's fine"), "It's fine");
$excerptEncoding = mb_internal_encoding();
mb_internal_encoding('ISO-8859-1');
expectSame('excerpt unicode length', excerptText('áááá extra', 5), 'áááá…');
mb_internal_encoding($excerptEncoding);

$encoded = json_encode(
    ['name' => "A</script>B\xFF"],
    JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_INVALID_UTF8_SUBSTITUTE
);
expectSame('json ld encode type', is_string($encoded), true);
expectSame('json ld keeps A', is_string($encoded) && str_contains($encoded, 'A'), true);
expectSame('json ld keeps B', is_string($encoded) && str_contains($encoded, 'B'), true);
expectSame('json ld blocks script close', is_string($encoded) && !str_contains($encoded, '</script>'), true);
expectSame('json ld hex tag', is_string($encoded) && str_contains($encoded, '\\u003C'), true);

if ($failures > 0) {
    exit(1);
}

echo "ok\n";
