const { execFileSync } = require("node:child_process");
const {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require("node:fs");
const { tmpdir } = require("node:os");
const { resolve } = require("node:path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const root = resolve(__dirname, "../..");
const catalog = readFileSync(resolve(root, "catalog.php"), "utf8");
const script = readFileSync(resolve(root, "assets/js/script.js"), "utf8");

describe("catalog server filter", () => {
  it("submits search, category, and language without JavaScript", () => {
    assert.match(
      catalog,
      /<form id="catalog-filters"[^>]*method="get"[^>]*action="\/catalog"/,
    );
    assert.match(catalog, /id="category-filter" name="category"/);
    assert.match(catalog, /id="language-filter" name="language"/);
    assert.match(catalog, /<noscript>[\s\S]*?<button type="submit"/);
    assert.match(catalog, /catalogBookMatches\(/);
    assert.match(
      catalog,
      /empty\(\$catalogVisibility\[\$index\]\) \? ' hidden'/,
    );
  });

  it("keeps the client filter from reloading and still updates the query string", () => {
    assert.match(script, /getElementById\("catalog-filters"\)/);
    assert.match(script, /preventDefault\(\)/);
    assert.match(script, /function writeFilterUrl\(/);
    assert.match(script, /params\.set\("q"/);
    assert.match(script, /params\.set\("category"/);
    assert.match(script, /params\.set\("language"/);
  });

  it("matches records the same way as the browser filter", () => {
    const output = execFileSync("php", ["tools/tests/catalog-match.php"], {
      cwd: root,
      encoding: "utf8",
    });
    assert.match(output, /^ok\n$/);
  });

  it("renders the valid secondary link and publication language from the fallback catalog", (t) => {
    const fixture = mkdtempSync(resolve(tmpdir(), "books-catalog-"));
    t.after(() => rmSync(fixture, { recursive: true, force: true }));
    for (const dir of ["data", "includes"]) mkdirSync(resolve(fixture, dir));
    for (const path of [
      "catalog.php",
      "includes/footer.php",
      "includes/functions.php",
      "includes/header.php",
    ]) {
      copyFileSync(resolve(root, path), resolve(fixture, path));
    }
    writeFileSync(
      resolve(fixture, "data/books.json"),
      JSON.stringify([
        null,
        { title: "Incomplete row" },
        {
          id: 1,
          title: "Test publication",
          author: "Test author",
          language: "Slovak",
          description: { invalid: "nested data" },
          url: "/invalid link",
          web_url: "https://example.test/valid",
        },
      ]),
    );
    // Disable the configured MySQL driver so the fixture cannot use a live DB.
    const html = execFileSync("php", ["-n", "catalog.php"], {
      cwd: fixture,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    assert.match(html, /href="https:\/\/example\.test\/valid" lang="sk"/);
    assert.doesNotMatch(html, /href="#"/);

    const jsonLd = html.match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
    );
    assert.ok(jsonLd);
    const page = JSON.parse(jsonLd[1]);
    assert.equal(page.mainEntity.numberOfItems, 1);
    assert.equal(page.mainEntity.itemListElement[0].item.inLanguage, "sk");
    assert.doesNotMatch(html, /Incomplete row|nested data/);

    for (const invalid of ['{"unexpected":"object"}', '"string"', "["]) {
      writeFileSync(resolve(fixture, "data/books.json"), invalid);
      const empty = execFileSync("php", ["-n", "catalog.php"], {
        cwd: fixture,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
      assert.match(empty, /"numberOfItems":\s*0/);
      assert.doesNotMatch(empty, /class="book-item\b/);
    }
  });
});
