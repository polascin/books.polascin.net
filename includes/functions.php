<?php

// functions.php - Helper functions and database connection for the application

/**
 * Basic .env loader since we aren't using composer packages yet
 */
function loadEnv($path) {
    if (!is_file($path)) {
        return false;
    }

    $lines = @file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return false;
    }

    foreach ($lines as $line) {
        if (strpos(trim($line), '#') === 0) continue;
        if (strpos($line, '=') !== false) {
            list($name, $value) = explode('=', $line, 2);
            // Trim surrounding whitespace first: a trailing space or a stray
            // CR from a CRLF file would otherwise become part of the password.
            $value = trim($value);
            // Remove one matching pair of quotes, not any quote character —
            // a password that legitimately ends in " must survive intact.
            if (strlen($value) >= 2 && $value[0] === $value[strlen($value) - 1] && ($value[0] === '"' || $value[0] === "'")) {
                $value = substr($value, 1, -1);
            }
            $_ENV[trim($name)] = $value;
        }
    }
    return true;
}

/**
 * Loads .env at most once per request.
 */
function loadEnvOnce() {
    static $loaded = false;
    if (!$loaded) {
        $loaded = true;
        $privateEnv = dirname(__DIR__, 3) . '/private/books.env';
        loadEnv(is_readable($privateEnv) ? $privateEnv : __DIR__ . '/../.env');
    }
}

/**
 * Reads a configuration value from .env, falling back to $default.
 */
function envValue($key, $default = '') {
    loadEnvOnce();
    return $_ENV[$key] ?? $default;
}

/**
 * Decides whether PHP errors are rendered to the visitor.
 *
 * Displayed errors leak absolute server paths and stack traces, so display is
 * off unless APP_DEBUG is explicitly enabled in .env. Errors are always
 * written to the server log regardless.
 */
function configureErrorReporting() {
    $debug = filter_var(envValue('APP_DEBUG', 'false'), FILTER_VALIDATE_BOOLEAN);
    ini_set('display_errors', $debug ? '1' : '0');
    ini_set('display_startup_errors', $debug ? '1' : '0');
    ini_set('log_errors', '1');
    error_reporting(E_ALL);
}

configureErrorReporting();

/**
 * Get PDO Database Connection
 */
function getDbConnection() {
    // One attempt per request: when the host is down, retrying would multiply
    // the connect timeout for every caller.
    static $pdo = null;
    static $attempted = false;
    if ($attempted) {
        return $pdo;
    }
    $attempted = true;

    if (!class_exists(PDO::class)) {
        error_log('DB connection unavailable: PDO extension is missing.');
        return null;
    }

    $host    = envValue('DB_HOST', 'localhost');
    $port    = envValue('DB_PORT', '3306');
    $db      = envValue('DB_NAME');
    $user    = envValue('DB_USER');
    $pass    = envValue('DB_PASS');
    $charset = 'utf8mb4';

    $dsn = "mysql:host=$host;port=$port;dbname=$db;charset=$charset";
    $options = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
        // Fail fast when the database host is unreachable. Without this the
        // driver blocks until PHP's max_execution_time kills the request, so
        // the JSON fallback in getBooks() never runs and the page dies with a
        // fatal error instead of degrading gracefully.
        PDO::ATTR_TIMEOUT            => 3,
    ];

    try {
        $pdo = new PDO($dsn, $user, $pass, $options);
    } catch (\Throwable $e) {
        error_log('DB connection failed (' . get_class($e) . ', code ' . $e->getCode() . ').');
        $pdo = null;
    }

    return $pdo;
}

/**
 * Load books from MariaDB database.
 * Falls back to JSON if database connection fails or table doesn't exist.
 *
 * @return array Array of books
 */
function getBooks() {
    $pdo = getDbConnection();

    if ($pdo) {
        try {
            $stmt = $pdo->query('SELECT * FROM books ORDER BY id ASC');
            return $stmt->fetchAll();
        } catch (\PDOException $e) {
            // Table might not exist yet — fall through to JSON, but log so a
            // broken schema is visible in server logs rather than silent.
            error_log('getBooks() DB query failed, using JSON fallback (code ' . $e->getCode() . ').');
        }
    }

    // Fallback to JSON file if db query fails
    $filepath = __DIR__ . '/../data/books.json';
    if (!file_exists($filepath)) {
        return [];
    }

    $jsonData = @file_get_contents($filepath);
    $data = $jsonData === false ? null : json_decode($jsonData);
    if (!is_array($data)) {
        error_log('Catalog fallback could not read a JSON list.');
        return [];
    }

    $books = [];
    foreach ($data as $row) {
        if (!$row instanceof stdClass || !is_string($row->title ?? null)
            || trim($row->title) === '' || !is_string($row->author ?? null)
            || trim($row->author) === '') {
            error_log('Catalog fallback skipped a record without a valid title or author.');
            continue;
        }

        // Catalog fields are text or numbers. Ignore nested values so a
        // malformed optional field cannot break otherwise readable records.
        $books[] = array_filter((array)$row, static fn ($value) => is_scalar($value));
    }
    return $books;
}

/**
 * Return the canonical site URL.
 */
function getSiteUrl() {
    return rtrim(envValue('SITE_URL', 'https://books.polascin.net'), '/');
}

/**
 * Build an absolute URL from a relative site path.
 */
function buildAbsoluteUrl($path = '/') {
    if (is_string($path) && preg_match('#^https?://#i', $path)) {
        return $path;
    }

    $normalizedPath = '/' . ltrim((string) $path, '/');
    $fragment = '';
    $hashPos = strpos($normalizedPath, '#');
    if ($hashPos !== false) {
        $fragment = substr($normalizedPath, $hashPos);
        $normalizedPath = substr($normalizedPath, 0, $hashPos);
    }

    if ($normalizedPath === '/index.php') {
        $normalizedPath = '/';
    }

    // Public pages are served at extensionless paths; keep canonicals, OG,
    // JSON-LD, and sitemap locs aligned with the nav (/catalog, /about, …).
    static $cleanPublicPaths = [
        '/catalog.php' => '/catalog',
        '/about.php' => '/about',
        '/privacy.php' => '/privacy',
        '/terms.php' => '/terms',
    ];
    if (isset($cleanPublicPaths[$normalizedPath])) {
        $normalizedPath = $cleanPublicPaths[$normalizedPath];
    }

    return getSiteUrl() . $normalizedPath . $fragment;
}

/**
 * Trim text to a search-friendly description length.
 */
function excerptText($text, $limit = 160) {
    $collapsed = preg_replace('/\s+/u', ' ', strip_tags((string) $text));
    // The /u pattern fails on invalid UTF-8 and returns null. trim(null) is
    // deprecated since PHP 8.1 and would be logged on every catalog render.
    $text = trim($collapsed ?? '');

    if ($text === '') {
        return '';
    }

    if (function_exists('mb_strlen') && function_exists('mb_substr')) {
        // Pass UTF-8 explicitly. Without it, length follows
        // mb_internal_encoding() and a multibyte character can be split.
        if (mb_strlen($text, 'UTF-8') <= $limit) {
            return $text;
        }

        return rtrim(mb_substr($text, 0, $limit - 1, 'UTF-8')) . '…';
    }

    if (strlen($text) <= $limit) {
        return $text;
    }

    return rtrim(substr($text, 0, $limit - 1)) . '…';
}

/**
 * Return the default social preview image.
 */
function getDefaultSeoImage() {
    return buildAbsoluteUrl('assets/images/author.png');
}

/**
 * Version a static asset URL with the file's modification time.
 *
 * Lets the server hand out long-lived cache headers for /assets/ while a
 * rebuilt stylesheet or script still reaches returning visitors immediately.
 */
function assetUrl($path) {
    $normalizedPath = '/' . ltrim((string) $path, '/');
    $filesystemPath = __DIR__ . '/..' . $normalizedPath;
    $modifiedAt = @filemtime($filesystemPath);

    if ($modifiedAt === false) {
        return esc_html($normalizedPath);
    }

    return esc_html($normalizedPath . '?v=' . $modifiedAt);
}

/**
 * Sanitize output for HTML
 */
function esc_html($string) {
    // ENT_QUOTES alone returns "" when the value contains one invalid byte,
    // which deletes the whole title, attribute or link label. ENT_SUBSTITUTE
    // keeps the surrounding text. Valid UTF-8 is encoded the same way,
    // including an apostrophe as &#039;.
    return htmlspecialchars($string ?? '', ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * The legacy isbn column also contains ASINs and publication identifiers.
 * Keep those distinct in the visible catalog and structured data.
 */
function getBookIdentifier($value) {
    $value = trim((string)$value);
    if ($value === '' || strcasecmp($value, 'N/A') === 0) {
        return null;
    }

    $label = 'ID';
    if (preg_match('/^(?:[0-9]{9}[0-9X]|[0-9]{13})$/', $value)) {
        $label = 'ISBN';
    } elseif (preg_match('/^B0[A-Z0-9]{8}$/', $value)) {
        $label = 'ASIN';
    }

    return ['label' => $label, 'value' => $value];
}

/**
 * Sanitize URLs for href/src attributes.
 */
function safeUrl($url) {
    $url = trim((string)$url);

    // Keep browser URL normalization from changing the validated path.
    if ($url === '' || preg_match('/[\x00-\x20\x7f\\\\]/', $url) === 1) {
        return '#';
    }

    // A site-relative path, but never a protocol-relative one: "//evil.test"
    // also starts with a slash and would silently become an external link.
    if (str_starts_with($url, '/') && !str_starts_with($url, '//')) {
        return esc_html($url);
    }

    if (filter_var($url, FILTER_VALIDATE_URL)) {
        $scheme = strtolower((string)parse_url($url, PHP_URL_SCHEME));
        // user:pass@host still validates as http(s), but the text before @
        // hides the real host. An @ in the path has no user component.
        $user = parse_url($url, PHP_URL_USER);
        $password = parse_url($url, PHP_URL_PASS);
        if (($scheme === 'http' || $scheme === 'https') && $user === null && $password === null) {
            return esc_html($url);
        }
    }

    return '#';
}

// ECMAScript whitespace, shared by trimming and identifier normalization.
// U+0085 is not JavaScript whitespace and is intentionally absent.
const CATALOG_SEARCH_WHITESPACE = '\x{0009}-\x{000D}\x{0020}\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}';

// Removed from identifiers only. catalogTrim() must keep these characters.
// \x{002D} is a literal hyphen inside the class, not a range operator.
const CATALOG_IDENTIFIER_SEPARATORS = '\x{002D}\x{00AD}\x{2010}\x{2011}\x{2012}\x{2013}\x{2014}\x{2212}\x{FE63}\x{FF0D}';

/** Trim the same whitespace as String.prototype.trim in the catalog script. */
function catalogTrim(string $value): string
{
    $edge = '[' . CATALOG_SEARCH_WHITESPACE . ']';

    return preg_replace('/^' . $edge . '+|' . $edge . '+$/uD', '', $value) ?? '';
}

/**
 * BCP 47 code for a known publication language.
 */
function catalogLanguageCode(string $language): string
{
    return match (catalogFold(catalogTrim($language))) {
        'english' => 'en',
        'slovak' => 'sk',
        'german' => 'de',
        'italian' => 'it',
        default => '',
    };
}

/**
 * Read one short query parameter. Arrays and invalid UTF-8 become empty so a
 * crafted request cannot warn or inflate the catalog page.
 */
function catalogRequestText(string $key, int $limit): string
{
    if (!isset($_GET[$key]) || is_array($_GET[$key])) {
        return '';
    }

    $value = catalogTrim((string)$_GET[$key]);
    if ($value === '') {
        return '';
    }

    if (function_exists('mb_substr')) {
        return mb_substr($value, 0, $limit, 'UTF-8');
    }

    preg_match('/^.{0,' . $limit . '}/us', $value, $prefix);

    return $prefix[0] ?? '';
}

/**
 * Case-fold text the same way the catalog script lowercases a query.
 */
function catalogFold(string $value): string
{
    if (function_exists('mb_check_encoding') && !mb_check_encoding($value, 'UTF-8')) {
        return '';
    }

    if (function_exists('mb_strtolower')) {
        return mb_strtolower($value, 'UTF-8');
    }

    return strtolower($value);
}

/**
 * Keep a requested category or language only when it is one of the real values.
 * An unknown value must not filter the shelf while the control still says "All".
 */
function catalogCanonicalChoice(array $choices, string $requested): string
{
    if ($requested === '') {
        return '';
    }

    $folded = catalogFold($requested);
    foreach ($choices as $choice) {
        $text = (string)$choice;
        if (catalogFold($text) === $folded) {
            return $text;
        }
    }

    return '';
}

/**
 * Strip spaces, ASCII hyphens and common Unicode dashes so an ISBN query
 * matches the stored identifier. Soft hyphen U+00AD is included. Same rule
 * as normalizeIdentifier() in assets/js/script.js.
 */
function catalogNormalizeIdentifier(string $value): string
{
    $stripped = preg_replace(
        '/[' . CATALOG_SEARCH_WHITESPACE . CATALOG_IDENTIFIER_SEPARATORS . ']+/u',
        '',
        catalogFold($value)
    );

    return $stripped === null ? '' : $stripped;
}

/**
 * Whether one catalog record matches the active search and filters.
 * Keep this aligned with filterBooks() in assets/js/script.js.
 */
function catalogRecordMatches(
    string $title,
    string $author,
    string $identifier,
    string $category,
    string $language,
    string $query,
    string $categoryFilter,
    string $languageFilter
): bool {
    // Trim here, not only in catalogRequestText(). The browser filter trims the
    // same way, so "  vital  " and a blank query agree before and after reload.
    // catalogTrim() also drops U+00A0, which PHP trim() would leave in place.
    $query = catalogTrim($query);
    $search = catalogFold($query);
    $searchIdentifier = catalogNormalizeIdentifier($query);
    $matchesSearch = $search === ''
        || str_contains(catalogFold($title), $search)
        || str_contains(catalogFold($author), $search)
        || ($searchIdentifier !== '' && str_contains(catalogNormalizeIdentifier($identifier), $searchIdentifier));
    $matchesCategory = $categoryFilter === '' || catalogFold($category) === catalogFold($categoryFilter);
    $matchesLanguage = $languageFilter === '' || catalogFold($language) === catalogFold($languageFilter);

    return $matchesSearch && $matchesCategory && $matchesLanguage;
}

/**
 * @param array<string, mixed> $book
 */
function catalogBookMatches(array $book, string $query, string $category, string $language): bool
{
    $identifier = getBookIdentifier($book['isbn'] ?? '');
    $identifierValue = is_array($identifier) ? (string)($identifier['value'] ?? '') : '';

    return catalogRecordMatches(
        (string)($book['title'] ?? ''),
        (string)($book['author'] ?? ''),
        $identifierValue,
        trim((string)($book['category'] ?? '')),
        trim((string)($book['language'] ?? '')),
        $query,
        $category,
        $language
    );
}
