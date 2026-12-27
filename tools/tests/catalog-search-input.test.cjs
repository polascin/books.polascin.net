const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const root = resolve(__dirname, "../..");
const catalog = readFileSync(resolve(root, "catalog.php"), "utf8");
const functions = readFileSync(resolve(root, "includes/functions.php"), "utf8");
const style = readFileSync(resolve(root, "assets/css/style.css"), "utf8");
const header = readFileSync(resolve(root, "includes/header.php"), "utf8");

describe("catalog search field", () => {
  it("uses a search input with autocomplete off and enterkeyhint", () => {
    assert.match(catalog, /id="search-books"/);
    assert.match(catalog, /type="search"/);
    assert.match(catalog, /autocomplete="off"/);
    assert.match(catalog, /enterkeyhint="search"/);
    assert.match(
      catalog,
      /aria-label="Search catalog by title, author, or ISBN\/ID"/,
    );
    assert.match(catalog, /placeholder="Search by title, author, or ISBN\/ID"/);
    assert.match(catalog, /id="search-books"[^>]*maxlength="200"/);
    assert.match(catalog, /data-identifier="/);
    assert.doesNotMatch(
      catalog,
      /<input[^>]*id="search-books"[^>]*type="text"/s,
    );
  });

  it("keeps the native clear control after neutralizing WebKit search chrome", () => {
    assert.match(
      style,
      /\.catalog-search-input\[type="search"\]\s*\{[^}]*padding-right:\s*2\.5rem/s,
    );
    assert.match(
      style,
      /\.catalog-search-input\[type="search"\]::-webkit-search-cancel-button/,
    );
    assert.match(header, /viewport-fit=cover/);
  });

  it("keeps the search placeholder above the contrast floor", () => {
    assert.match(
      style,
      /\.catalog-search-input::placeholder\s*\{[^}]*color:\s*#475569/s,
    );
    assert.match(
      style,
      /\.catalog-search-input::placeholder\s*\{[^}]*opacity:\s*1/s,
    );
    assert.match(
      style,
      /\.catalog-search-input::-moz-placeholder\s*\{[^}]*color:\s*#475569/s,
    );
    assert.doesNotMatch(
      style,
      /\.catalog-search-input::-moz-placeholder\s*,\s*\.catalog-search-input::placeholder/,
    );
  });

  it("prefills the search field from the q query parameter", () => {
    assert.match(catalog, /catalogRequestText\('q', 200\)/);
    assert.match(
      functions,
      /function catalogRequestText\(string \$key, int \$limit\): string/,
    );
    assert.match(functions, /\$_GET\[\$key\]/);
    assert.match(
      catalog,
      /id="search-books"[^>]*name="q"[^>]*value="<\?php echo esc_html\(\$catalogQuery\); \?>"/s,
    );
  });
});
