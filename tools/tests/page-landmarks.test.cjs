const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const root = resolve(__dirname, "../..");
const about = readFileSync(resolve(root, "about.php"), "utf8");
const catalog = readFileSync(resolve(root, "catalog.php"), "utf8");
const home = readFileSync(resolve(root, "index.php"), "utf8");
const style = readFileSync(resolve(root, "assets/css/style.css"), "utf8");

describe("primary page landmarks", () => {
  it("names the about and catalog sections from their visible headings", () => {
    assert.match(
      about,
      /<section[^>]*id="about"[^>]*aria-labelledby="about-heading"[^>]*>[\s\S]*?<h1 id="about-heading"/,
    );
    assert.match(
      catalog,
      /<section[^>]*id="catalog"[^>]*aria-labelledby="catalog-heading"[^>]*>[\s\S]*?<h1 id="catalog-heading"/,
    );
  });

  it("names the home section from its visible heading", () => {
    assert.match(
      home,
      /<section[^>]*id="home"[^>]*aria-labelledby="home-heading"[^>]*>[\s\S]*?<h1 id="home-heading"/,
    );
  });

  it("keeps the ex libris card inside a narrow viewport", () => {
    assert.match(home, /w-80 max-w-\[calc\(100%-2rem\)\]/);
  });

  it("marks Latin phrases so a screen reader does not speak them as English", () => {
    assert.match(home, /lang="la"[^>]*>\s*EX LIBRIS/);
    assert.match(home, /lang="la"[^>]*>\s*ex bibliotheca/);
    assert.match(home, /<span lang="la">Catalogus Librorum<\/span>/);
    assert.match(home, /<span lang="la">De Auctore<\/span>/);
    assert.match(catalog, /<h1 id="catalog-heading" lang="la"/);
    assert.match(about, /<h1 id="about-heading" lang="la"/);
  });

  it("wraps the catalog kicker and the mobile brand instead of clipping them", () => {
    assert.match(style, /\.catalog-kicker\s*\{[^}]*display:\s*block/s);
    assert.match(style, /\.catalog-kicker\s*\{[^}]*max-width:\s*100%/s);
    assert.match(style, /@media \(max-width: 639px\)/);
    assert.match(
      style,
      /body > header \.container > a\.font-cinzel\s*\{[^}]*display:\s*block/s,
    );
  });

  it("lets wide tracking labels wrap inside a 320px viewport", () => {
    assert.match(
      home,
      /inline-flex max-w-\[calc\(100%-2rem\)\][\s\S]*View[\s\S]*Catalogus Librorum/,
    );
    assert.equal(
      (about.match(/inline-flex max-w-full min-h-\[2\.75rem\]/g) || []).length,
      3,
    );
  });
});
