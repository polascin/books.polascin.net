const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");

const books = JSON.parse(
  readFileSync(resolve(__dirname, "../../data/books.json"), "utf8"),
);
const catalogMigration = readFileSync(
  resolve(
    __dirname,
    "../sql/2026-10-08_nefro_editorials_and_german_editions.sql",
  ),
  "utf8",
);
const kindleMigration = readFileSync(
  resolve(__dirname, "../sql/2026-10-11_nefro_baza_1_kindle_editions.sql"),
  "utf8",
);
const newPublicationsMigration = readFileSync(
  resolve(__dirname, "../sql/2026-10-18_metafyzika_3_and_generacie.sql"),
  "utf8",
);
const metafyzika45Migration = readFileSync(
  resolve(__dirname, "../sql/2026-10-24_metafyzika_4_and_5.sql"),
  "utf8",
);
const italianMigration = readFileSync(
  resolve(__dirname, "../sql/2026-10-19_italian_sknb_editions.sql"),
  "utf8",
);
const docxRemovalMigration = readFileSync(
  resolve(
    __dirname,
    "../sql/2026-10-29_remove_docx_formats_and_marza_price.sql",
  ),
  "utf8",
);

// 2026-10-29: DOCX was dropped from every offered format list with REPLACE()
// statements, so the older migrations below still carry the earlier wording.
// This maps a current JSON description back to that wording for the tests
// that compare a historical migration with data/books.json.
const DOCX_REMOVAL_PAIRS = [
  ["PDF, EPUB, AZW3, DOCX a ODT", "PDF, EPUB, AZW3 a ODT"],
  ["PDF, EPUB, AZW3, DOCX, ODT", "PDF, EPUB, AZW3, ODT"],
  ["PDF, EPUB, AZW3, DOCX und ODT", "PDF, EPUB, AZW3 und ODT"],
];

function descriptionBeforeDocxRemoval(description) {
  return DOCX_REMOVAL_PAIRS.reduce(
    (text, [before, after]) => text.split(after).join(before),
    description,
  );
}

test("Italian SK Nefro migration mirrors JSON and backs up before transaction", () => {
  for (const key of ["NEFRO-SKNB-1-IT", "NEFRO-SKNB-1-K-IT"]) {
    const entry = books.find((book) => book.isbn === key);
    assert.ok(entry, `${key} must exist in books.json`);
    for (const field of [
      "description",
      "cover_image",
      "url",
      "web_url",
      "title",
    ]) {
      const expected =
        field === "description"
          ? descriptionBeforeDocxRemoval(entry[field])
          : entry[field];
      assert.ok(italianMigration.includes(expected), `${key}: ${field}`);
    }
  }
  assert.ok(
    italianMigration.indexOf("CREATE TABLE IF NOT EXISTS") <
      italianMigration.indexOf("\nSTART TRANSACTION;"),
  );
});

test("SK Nefro Báza 1 Kindle editions have distinct verified catalog records", () => {
  const expected = [
    {
      isbn: "B0HM2VHKFV",
      title:
        "SK Nefro Báza 1: Súhrn odborných článkov z portálu nefro.polascin.net, apríl - október 2026 (Kindle Edition)",
      language: "Slovak",
      author: "MUDr. Ľubomír Polaščín",
      url: "https://www.amazon.co.uk/SK-Nefro-B%C3%A1za-odborn%C3%BDch-nefro-polascin-net-ebook/dp/B0HM2VHKFV",
      webUrl: "https://nefro.polascin.net/publikacia.php?slug=sk-nefro-baza-1",
      description: /405 odborných článkov.*1 745 strán/u,
    },
    {
      isbn: "B0HM3F4F8T",
      title:
        "SK Nefro Báza 1 - English edition: Collected specialist articles from nefro.polascin.net, April - October 2026 (Kindle Edition)",
      language: "English",
      author: "Ľubomír Polaščín",
      url: "https://www.amazon.co.uk/Nefro-B%C3%A1za-Collected-specialist-nefro-polascin-net-ebook/dp/B0HM3F4F8T",
      webUrl:
        "https://nefro.polascin.net/publikacia.php?slug=sk-nefro-baza-1-en",
      description:
        /387 specialist articles.*1,782 pages and 393 illustrations/u,
    },
  ];

  for (const expectedEntry of expected) {
    const matches = books.filter(
      (entry) =>
        entry.isbn === expectedEntry.isbn ||
        entry.title === expectedEntry.title,
    );
    assert.equal(matches.length, 1, `${expectedEntry.isbn} must appear once`);

    const [entry] = matches;
    assert.equal(entry.title, expectedEntry.title);
    assert.equal(entry.author, expectedEntry.author);
    assert.equal(entry.year, 2026);
    assert.equal(entry.isbn.length <= 20, true);
    assert.equal(entry.url, expectedEntry.url);
    assert.equal(entry.web_url, expectedEntry.webUrl);
    assert.equal(entry.language, expectedEntry.language);
    assert.equal(entry.category, "Medical");
    assert.match(entry.description, expectedEntry.description);
    assert.ok(kindleMigration.includes(`'${entry.title}'`));
    assert.ok(kindleMigration.includes(`'${entry.url}'`));
    assert.ok(kindleMigration.includes(`'${entry.web_url}'`));
    assert.ok(kindleMigration.includes(`'${expectedEntry.isbn}'`));
    assert.ok(kindleMigration.includes(entry.description));
    assert.doesNotMatch(JSON.stringify(entry), /Ã|Ä|Å/u);
  }
});
const salesSourceMigration = readFileSync(
  resolve(__dirname, "../sql/2026-10-11_nefro_bwo_de_sales_source.sql"),
  "utf8",
);

test("Vital Algorithm descriptions use the correct Slovak diacritics", () => {
  for (const asin of [
    "B0FFGG4K4D",
    "B0GGJXHQDH",
    "B0GGQGWGQY",
    "B0GGQL6LTT",
    "B0G4JLDMWG",
  ]) {
    const book = books.find((entry) => entry.url.endsWith(`/${asin}`));

    assert.ok(book, `Book with ASIN ${asin} must exist`);
    assert.match(book.description, /Dr\. Jana Bravcová/);
    assert.match(book.description, /Dr\. Ľubomír Polaščín/);
    assert.doesNotMatch(book.description, /Ã|Ä|Å/);
  }
});

test("Vital Algorithm 1st edition print is labeled as Hardcover", () => {
  const book = books.find((entry) => entry.url.endsWith("/B0G4JLDMWG"));
  assert.ok(book, "Book with ASIN B0G4JLDMWG must exist");
  assert.match(book.title, /\(Hardcover\)$/);
  assert.match(book.description, /^Hardcover - November 29, 2025/);
});

test("SK Nefro Báza 1 is held once, with both verified channels", () => {
  const primary =
    "https://nefro.polascin.net/publikacia.php?slug=sk-nefro-baza-1";
  const secondary = "https://polascin.gumroad.com/l/sk-nefro-baza-1";

  const matches = books.filter(
    (entry) =>
      entry.isbn === "NEFRO-SKNB-1" ||
      entry.url === primary ||
      entry.web_url === secondary ||
      entry.title === "SK Nefro Báza 1",
  );
  assert.equal(matches.length, 1, "SK Nefro Báza 1 must appear exactly once");

  const [book] = matches;
  assert.equal(book.author, "MUDr. Ľubomír Polaščín");
  assert.equal(book.year, 2026);
  assert.equal(book.language, "Slovak");
  assert.equal(book.category, "Digital Product");

  // nefro.polascin.net is the primary source: it is the publisher's own
  // publication page and the only channel that states the full metadata.
  // Gumroad is the secondary sales channel, kept in web_url.
  assert.equal(book.url, primary);
  assert.equal(book.web_url, secondary);
  assert.equal(
    book.cover_image,
    "https://nefro.polascin.net/img/publikacie/sk-nefro-baza-1-obalka.jpg",
  );

  // Figures as printed on the primary page, verified 2026-10-03.
  assert.match(book.description, /^E-kniha, 1\. vydanie - október 2026\./u);
  assert.match(book.description, /387 odborných článkov/u);
  assert.match(book.description, /1745 strán, 393 ilustrácií, 579608 slov/u);
  assert.doesNotMatch(book.description, /405|476/u);
  assert.match(book.description, /PDF, EPUB, AZW3 a ODT/u);
  assert.match(
    book.description,
    /7 EUR za jeden formát, 12 EUR za všetky formáty/u,
  );

  // No ISBN and no DOI are published for this title; none may be invented.
  // The isbn column holds a catalog key derived from the primary source slug,
  // which getBookIdentifier() renders as "ID" rather than as an ISBN.
  assert.equal(book.isbn, "NEFRO-SKNB-1");
  assert.match(book.description, /Bez ISBN a DOI/u);
  assert.doesNotMatch(book.description, /\bISBN\s*[0-9]/u);
  assert.doesNotMatch(book.description, /\bdoi\.org|\bDOI\s*:/iu);

  assert.doesNotMatch(JSON.stringify(book), /Ã|Ä|Å/u);
});

test("NEFRO-BWO-DE keeps the free PDF primary and adds the paid Gumroad bundle", () => {
  const matches = books.filter((entry) => entry.isbn === "NEFRO-BWO-DE");
  assert.equal(
    matches.length,
    1,
    "NEFRO-BWO-DE must remain a single catalog record",
  );

  const [book] = matches;
  assert.equal(book.title, "SK Nefro: Belegt, wahrscheinlich, offen");
  assert.equal(book.language, "German");
  assert.equal(book.category, "Digital Product");
  assert.equal(
    book.url,
    "https://polascin.net/library.php?slug=sk-nefro-belegt-wahrscheinlich-offen&lang=sk",
  );
  assert.equal(
    book.web_url,
    "https://polascin.gumroad.com/l/sk-nefro-belegt-wahrscheinlich-offen-de",
  );
  assert.match(book.description, /^Kostenloses PDF \(105 Seiten\)/u);
  assert.match(
    book.description,
    /16 Kapitel-Editorials und einem Editorial zum Anhang/u,
  );
  assert.match(book.description, /separates kostenpflichtiges Gumroad-Paket/iu);
  assert.match(
    book.description,
    /17 erweiterte Kapitel-Editorials zu 387 Fachartikeln/u,
  );
  assert.match(book.description, /PDF, EPUB, AZW3 und ODT; ohne DRM/u);
  assert.match(book.description, /keine offene Lizenz/u);
  assert.match(book.description, /Ohne ISBN und DOI/u);
  assert.doesNotMatch(book.description, /Ã|Ä|Å/u);

  assert.match(
    salesSourceMigration,
    /CREATE TABLE IF NOT EXISTS[\s\S]*?START TRANSACTION/u,
  );
  assert.match(salesSourceMigration, /WHERE isbn = 'NEFRO-BWO-DE'/u);
  assert.match(salesSourceMigration, /NOT \(description <=>/u);
  assert.match(salesSourceMigration, /NOT \(web_url <=>/u);
  assert.match(salesSourceMigration, /COMMIT;[\s\S]*?Rollback/u);
  assert.ok(
    salesSourceMigration.includes(
      descriptionBeforeDocxRemoval(book.description),
    ),
    "SQL migration must contain the exact JSON description",
  );
  assert.ok(
    salesSourceMigration.includes(`'${book.web_url}'`),
    "SQL migration must contain the exact JSON secondary URL",
  );
});

test("Via practica KDIGO 2024 paper has a unique, correctly encoded record", () => {
  const source =
    "https://www.solen.sk/sk/casopisy/via-practica/chronicka-choroba-obliciek-v-ambulancii-vld-kdigo-2024-v-klinickej-praxi";
  const matches = books.filter(
    (entry) =>
      entry.isbn === "VP-2026-3-4-KDIGO" ||
      entry.url === source ||
      entry.title ===
        "Chronická choroba obličiek v ambulancii VLD: KDIGO 2024 v klinickej praxi",
  );
  assert.equal(matches.length, 1);
  const [paper] = matches;
  // Deliberately no assertion on books.length or paper.id: the catalog length
  // is whatever the number of unique publications happens to be (the 2012
  // Forum diabetologicum article was held twice and merged on 2026-10-02), and
  // a record's id follows its position, not its identity. Uniqueness of the
  // record is asserted above and in catalog-parity.test.cjs.
  assert.equal(paper.author, "MUDr. Ľubomír Polaščín");
  assert.equal(paper.url, source);
  assert.equal(paper.category, "Academic Paper");
  assert.equal(paper.language, "Slovak");
  assert.match(
    paper.description,
    /Via practica 3-4\/2026.*V skratke.*ISSN 1339-424X/,
  );
  assert.match(paper.description, /len pre predplatiteľov/);
  assert.doesNotMatch(JSON.stringify(paper), /Ã|Ä|Å/);
});

test("ID 15: Polaščín 2014 CNNA presentation is correctly titled and attributed", () => {
  const cnnaUrl =
    "https://www.cnna.cz/docs/akce/nefrologie_2014_1_program-1eb3a.pdf";
  const matches = books.filter(
    (b) => b.url === cnnaUrl || b.title.includes("Dialyzačné roztoky"),
  );
  assert.equal(matches.length, 1, "ID 15 must exist exactly once");

  const [entry] = matches;
  assert.equal(entry.title, "Dialyzačné roztoky a dialyzačné koncentráty");
  assert.equal(entry.author, "L. Polaščín");
  assert.equal(entry.year, 2014);
  assert.equal(entry.language, "Slovak");
  assert.equal(entry.category, "Academic Paper");
  assert.equal(entry.url, cnnaUrl);

  // Must not carry the misattributed authors from adjacent lecture #7
  assert.doesNotMatch(entry.title, /citrátovou/i);
  assert.doesNotMatch(entry.description, /Dušek|Švarcová|Marková/i);

  // Must not claim to be full abstract text
  assert.match(entry.description, /programový záznam/i);
  assert.match(entry.description, /neoznačuje sa za plný text abstraktu/i);
});

test("ID 12 and ID 13: verified historical conference programs and authorship", () => {
  // ID 12: Tigis 2016 program. The same PDF is also the only source for the
  // two talks on printed pages 81 and 82, so the URL is shared on purpose.
  const tigisUrl =
    "https://www.tigis.cz/images/stories/Aktuality_nefro/2016/03/AVN_program_3_2016.pdf";
  const tigis = books.filter((b) => b.url === tigisUrl);
  assert.equal(
    tigis.length,
    3,
    "AVN 2016 program PDF is shared by three items",
  );
  const b12 = tigis.find((b) => /PONTICELLIHO SCHÉMY/i.test(b.title));
  assert.ok(b12, "ID 12 must link to verified Tigis program PDF");
  assert.match(b12.title, /PONTICELLIHO SCHÉMY/i);
  assert.match(b12.description, /programový záznam/i);
  assert.match(b12.description, /nejde o dostupný plný abstrakt/i);

  // ID 13: official KNS 2013 announcement reproduces the program.
  const knsUrl =
    "https://www.nefro.sk/aktuality/detail-novinky/wkd-svetovy-den-obliciek-bratislava-14/";
  const b13 = books.find((b) => b.url === knsUrl);
  assert.ok(
    b13,
    "ID 13 must link to the society’s KNS 2013 program announcement",
  );
  assert.equal(b13.author, "MUDr. Ľubomír Polaščín");
  assert.equal(b13.web_url, "");
  assert.match(b13.description, /programový záznam/i);
});

test("DIA interview links directly to the publisher’s article", () => {
  const article = books.find((book) => book.isbn === "DIA-2054968");
  assert.ok(article);
  assert.equal(
    article.url,
    "https://dia.hnonline.sk/dia/zdravie/2054968-cukrovka-nici-oblicky-coraz-viac",
  );
  assert.equal(article.web_url, "");
});

test("New editions (A, B, C, D) are held with verified metadata and channels", () => {
  // A. SK Nefro Báza 1 - English edition
  const a = books.find((b) => b.isbn === "NEFRO-SKNB-1-EN");
  assert.ok(a, "Candidate A must exist");
  assert.equal(a.language, "English");
  assert.equal(a.category, "Digital Product");
  assert.equal(a.author, "Ľubomír Polaščín, MD");
  assert.match(a.description, /387 articles, 1,782 pages, 393 illustrations/);
  assert.equal(a.web_url, "https://polascin.gumroad.com/l/sk-nefro-baza-1-en");

  // B. SK Nefro Báza 1 Kompendium
  const b = books.find((b) => b.isbn === "NEFRO-SKNB-1-KOMP");
  assert.ok(b, "Candidate B must exist");
  assert.equal(b.language, "Slovak");
  assert.equal(b.category, "Digital Product");
  assert.equal(b.author, "MUDr. Ľubomír Polaščín");
  assert.match(b.description, /387 odborných článkov/);
  assert.match(b.description, /261 strán/);
  assert.equal(
    b.web_url,
    "https://polascin.gumroad.com/l/sk-nefro-baza-1-kompendium",
  );

  // C. SK Nefro Báza 1 Compendium - English edition
  const c = books.find((b) => b.isbn === "NEFRO-SKNB-1-K-EN");
  assert.ok(c, "Candidate C must exist");
  assert.equal(c.language, "English");
  assert.equal(c.category, "Digital Product");
  assert.equal(c.author, "Ľubomír Polaščín, MD");
  assert.match(c.description, /387 articles/);
  assert.match(c.description, /386 article summaries/);
  assert.match(c.description, /275 pages/);
  assert.equal(
    c.web_url,
    "https://polascin.gumroad.com/l/sk-nefro-baza-1-kompendium-en",
  );

  // D. Metafyzika 2
  const d = books.find((b) => b.isbn === "METAFYZIKA-2");
  assert.ok(d, "Candidate D must exist");
  assert.equal(d.language, "Slovak");
  assert.equal(d.category, "Philosophy");
  assert.equal(d.author, "MUDr. Ľubomír Polaščín");
  assert.match(d.description, /23 strán/);
  assert.match(d.description, /Bezplatný digitálny text/);
  assert.equal(
    d.url,
    "https://polascin.net/library.php?slug=metafyzika-2&lang=sk",
  );
  assert.equal(
    d.web_url,
    "https://polascin.net/library_file.php?slug=metafyzika-2",
  );
});

const AVN_PROGRAM =
  "https://www.tigis.cz/images/stories/Aktuality_nefro/2016/03/AVN_program_3_2016.pdf";

test("AVN 2016 congress talks are program records, not articles", () => {
  const talks = [
    {
      isbn: "AVN-2016-MEMB",
      title: "Dopad voľby dialyzačnej membrány na hladinu albumínu",
      author: "Ľ. Polaščín, J. Kalatová, G. Karasová, L. Slezáková",
      page: /s\. 81/u,
      date: /20\. 10\. 2016/u,
    },
    {
      isbn: "AVN-2016-AMB",
      title: "Ekonomika nefrologickej ambulancie",
      author: "M. Alaxinová, Ľ. Polaščín",
      page: /s\. 82/u,
      date: /21\. 10\. 2016/u,
    },
  ];

  for (const expected of talks) {
    const matches = books.filter(
      (entry) => entry.isbn === expected.isbn || entry.title === expected.title,
    );
    assert.equal(
      matches.length,
      1,
      `${expected.isbn} must appear exactly once`,
    );

    const [talk] = matches;
    assert.equal(talk.isbn, expected.isbn);
    assert.ok(talk.isbn.length <= 20, `${talk.isbn} must fit VARCHAR(20)`);
    assert.equal(talk.title, expected.title);
    assert.equal(talk.author, expected.author);
    assert.equal(talk.year, 2016);
    assert.equal(talk.language, "Slovak");
    assert.equal(talk.category, "Academic Paper");
    assert.equal(talk.url, AVN_PROGRAM);
    assert.equal(talk.web_url, null);

    assert.match(talk.description, /programový záznam odbornej prednášky/iu);
    assert.match(talk.description, /kongresovú prednášku/iu);
    assert.match(talk.description, expected.page);
    assert.match(talk.description, expected.date);
    assert.match(talk.description, /nie o plný text článku ani abstraktu/u);
    assert.doesNotMatch(talk.description, /Odborný článok/u);
    assert.doesNotMatch(JSON.stringify(talk), /Ã|Ä|Å/u);

    for (const name of expected.author.split(", ")) {
      assert.ok(
        talk.author.includes(name) && talk.description.includes(name),
        `${expected.isbn} must attribute ${name} in the author field and the description`,
      );
    }
  }

  const membrane = books.find((entry) => entry.isbn === "AVN-2016-MEMB");
  const clinic = books.find((entry) => entry.isbn === "AVN-2016-AMB");
  assert.equal(
    clinic.author.indexOf("M. Alaxinová"),
    0,
    "the clinic-economics talk is led by M. Alaxinová",
  );
  assert.ok(membrane.author.startsWith("Ľ. Polaščín"));
});

test("2026 editions: new language records, verified metadata and catalog totals", () => {
  const catalog = books;
  const additions = [
    {
      isbn: "NEFRO-DPO-SK",
      title: "SK Nefro: Dokázané, pravdepodobné, otvorené",
      language: "Slovak",
      pages: /94 strán/u,
      url: "https://polascin.net/library.php?slug=sk-nefro-dokazane-pravdepodobne-otvorene&lang=sk",
    },
    {
      isbn: "NEFRO-PPO-EN",
      title: "SK Nefro: Proven, Probable, Open",
      language: "English",
      pages: /97 pages/u,
      url: "https://polascin.net/library.php?slug=sk-nefro-proven-probable-open&lang=sk",
    },
    {
      isbn: "NEFRO-BWO-DE",
      title: "SK Nefro: Belegt, wahrscheinlich, offen",
      language: "German",
      pages: /105 Seiten/u,
      url: "https://polascin.net/library.php?slug=sk-nefro-belegt-wahrscheinlich-offen&lang=sk",
    },
    {
      isbn: "NEFRO-SKNB-1-DE",
      title: "SK Nefro Báza 1 — Deutsche Ausgabe",
      language: "German",
      pages:
        /387 odborných článkov na 1912 stranách, 393 ilustrácií a 652560 slov/u,
      url: "https://nefro.polascin.net/publikacia.php?slug=sk-nefro-baza-1-de",
    },
    {
      isbn: "NEFRO-SKNB-1-K-DE",
      title: "SK Nefro Báza 1 Kompendium — Deutsche Ausgabe",
      language: "German",
      pages:
        /387 odborných článkov.*300 stranách; 137769 slov, bez ilustrácií/u,
      url: "https://nefro.polascin.net/publikacia.php?slug=sk-nefro-baza-1-kompendium-de",
    },
    {
      isbn: "METAFYZIKA",
      title: "Metafyzika",
      language: "Slovak",
      pages: /27\. septembra 2026.*1\. októbra 2026.*29 strán/u,
      url: "https://polascin.net/library.php?slug=metafyzika&lang=sk",
    },
    {
      isbn: "METAFYZIKA-3",
      title: "Metafyzika 3",
      language: "Slovak",
      pages: /18\. októbra 2026.*17\. októbra 2026.*25 strán, 359 kB/u,
      url: "https://polascin.net/library.php?slug=metafyzika-3&lang=sk",
    },
    {
      isbn: "METAFYZIKA-4",
      title: "Metafyzika 4",
      language: "Slovak",
      pages: /25\. októbra 2026.*24\. októbra 2026.*30 strán, 403 kB/u,
      url: "https://polascin.net/library.php?slug=metafyzika-4&lang=sk",
    },
    {
      isbn: "METAFYZIKA-5",
      title: "Metafyzika 5",
      language: "Slovak",
      pages:
        /1\. novembra 2026.*24\. októbra 2026.*Hranice medicíny.*36 strán, 669 kB/u,
      url: "https://polascin.net/library.php?slug=metafyzika-5&lang=sk",
    },
    {
      isbn: "GENERACIE-HIST",
      title: "Generácie v dejinách a v súčasnosti",
      language: "Slovak",
      pages: /17\. októbra 2026.*35 strán, 256 kB/u,
      url: "https://polascin.net/library.php?slug=generacie-v-dejinach-a-v-sucasnosti&lang=sk",
    },
    {
      isbn: "NEFRO-DPA-IT",
      title: "SK Nefro: Dimostrato, probabile, aperto",
      language: "Italian",
      pages: /13\. októbra 2026.*1,1 MB/u,
      url: "https://polascin.net/library.php?slug=sk-nefro-dimostrato-probabile-aperto&lang=sk",
    },
    {
      isbn: "NEFRO-SKNB-1-IT",
      title: "SK Nefro Báza 1 — Edizione italiana",
      language: "Italian",
      pages:
        /387 odborných článkov na 1853 stranách, 393 ilustrácií a 722612 slov/u,
      url: "https://nefro.polascin.net/publikacia.php?slug=sk-nefro-baza-1-it",
    },
    {
      isbn: "NEFRO-SKNB-1-K-IT",
      title: "SK Nefro Báza 1 Compendio — Edizione italiana",
      language: "Italian",
      pages:
        /387 odborných článkov.*290 stranách; 154412 slov, bez ilustrácií/u,
      url: "https://nefro.polascin.net/publikacia.php?slug=sk-nefro-baza-1-kompendium-it",
    },
  ];

  for (const expected of additions) {
    const matches = catalog.filter(
      (entry) =>
        entry.isbn === expected.isbn ||
        (entry.title === expected.title &&
          entry.language === expected.language &&
          entry.url === expected.url),
    );
    assert.equal(
      matches.length,
      1,
      `${expected.title} must appear exactly once`,
    );

    const [entry] = matches;
    assert.equal(entry.title, expected.title);
    assert.equal(entry.language, expected.language);
    assert.equal(
      entry.category,
      expected.isbn === "METAFYZIKA" ? "Philosophy" : "Digital Product",
    );
    assert.equal(entry.url, expected.url);
    assert.match(entry.description, expected.pages);
    assert.ok(entry.isbn.length <= 20, `${entry.isbn} must fit VARCHAR(20)`);
  }

  for (const key of ["NEFRO-DPO-SK", "NEFRO-PPO-EN", "NEFRO-BWO-DE"]) {
    const entry = catalog.find((book) => book.isbn === key);
    assert.match(entry.description, /16/u);
    assert.match(entry.description, /387/u);
    assert.match(
      entry.description,
      /not the complete|nejde o úplný|kein vollständiger/u,
    );
    assert.match(
      entry.description,
      /all rights reserved|všetky práva vyhradené|alle Rechte vorbehalten/u,
    );
    assert.match(
      entry.description,
      /does not grant an open license|neudeľuje otvorenú licenciu|keine offene Lizenz/u,
    );
  }

  assert.equal(catalog.length, 53);
  assert.equal(
    catalog.filter((entry) => entry.isbn !== "METAFYZIKA").length,
    52,
  );
  assert.equal(new Set(catalog.map((entry) => entry.category)).size, 9);
  assert.equal(new Set(catalog.map((entry) => entry.language)).size, 4);
  assert.equal(
    catalog.filter((entry) => entry.language === "German").length,
    3,
  );
  assert.equal(
    catalog.filter((entry) => entry.language === "Italian").length,
    3,
  );
  assert.deepEqual(
    catalog.map((entry) => entry.id),
    Array.from({ length: 53 }, (_, i) => i + 1),
  );
});

test("catalog migration mirrors the changed JSON record descriptions", () => {
  for (const key of [
    "NEFRO-SKNB-1",
    "NEFRO-DPO-SK",
    "NEFRO-PPO-EN",
    "NEFRO-SKNB-1-DE",
    "NEFRO-SKNB-1-K-DE",
    "METAFYZIKA",
  ]) {
    const entry = books.find((book) => book.isbn === key);
    assert.ok(entry, `${key} must exist in books.json`);
    assert.ok(
      catalogMigration.includes(
        descriptionBeforeDocxRemoval(entry.description),
      ),
      `${key}: SQL migration description must match data/books.json`,
    );
    assert.ok(
      catalogMigration.includes(`'${key}'`),
      `${key}: SQL migration must use the stable catalog key`,
    );
  }
});

test("new publication migration matches its JSON records and backs up before transaction", () => {
  for (const key of ["METAFYZIKA-3", "GENERACIE-HIST", "NEFRO-DPA-IT"]) {
    const entry = books.find((book) => book.isbn === key);
    assert.ok(entry, `${key} must exist in books.json`);
    assert.ok(newPublicationsMigration.includes(entry.description));
    assert.ok(newPublicationsMigration.includes(`'${key}'`));
    assert.ok(newPublicationsMigration.includes(`'${entry.url}'`));
    assert.ok(newPublicationsMigration.includes(`'${entry.web_url}'`));
  }

  assert.ok(
    newPublicationsMigration.indexOf("CREATE TABLE IF NOT EXISTS") <
      newPublicationsMigration.indexOf("\nSTART TRANSACTION;"),
    "backup table must be created before the transaction starts",
  );
});

test("Metafyzika 4 and 5 migration matches its JSON records and backs up before transaction", () => {
  for (const key of ["METAFYZIKA-4", "METAFYZIKA-5"]) {
    const entry = books.find((book) => book.isbn === key);
    assert.ok(entry, `${key} must exist in books.json`);
    assert.ok(metafyzika45Migration.includes(`'${entry.title}'`));
    assert.ok(metafyzika45Migration.includes(entry.description));
    assert.ok(metafyzika45Migration.includes(`'${key}'`));
    assert.ok(metafyzika45Migration.includes(`'${entry.url}'`));
    assert.ok(metafyzika45Migration.includes(`'${entry.web_url}'`));
    assert.equal(entry.cover_image, null);
    assert.equal(entry.language, "Slovak");
    assert.equal(entry.category, "Digital Product");
    assert.equal(entry.author, "MUDr. Ľubomír Polaščín");
    assert.equal(entry.year, 2026);
  }

  assert.ok(
    metafyzika45Migration.indexOf("CREATE TABLE IF NOT EXISTS") <
      metafyzika45Migration.indexOf("\nSTART TRANSACTION;"),
    "backup table must be created before the transaction starts",
  );
  assert.ok(
    metafyzika45Migration.includes(
      "books_backup_2026_10_24_metafyzika_4_and_5",
    ),
  );
  // Ids are pinned to the books.json ids: production AUTO_INCREMENT was already
  // 53 on 2026-10-24, so an unpinned insert would have drifted to 53 and 54.
  assert.match(metafyzika45Migration, /SELECT 52,\s+'Metafyzika 4'/u);
  assert.match(metafyzika45Migration, /SELECT 53,\s+'Metafyzika 5'/u);
});

test("DOCX removal migration mirrors JSON and backs up before transaction", () => {
  for (const book of books) {
    assert.doesNotMatch(
      String(book.description ?? ""),
      /DOCX/u,
      `${book.isbn}: DOCX is no longer offered in any publication`,
    );
  }
  for (const [before, after] of DOCX_REMOVAL_PAIRS) {
    assert.ok(
      docxRemovalMigration.includes(
        `REPLACE(description, '${before}', '${after}')`,
      ),
      `migration must rewrite "${before}"`,
    );
  }

  const marza = books.find((book) => book.isbn === "MARZA-Z-KRVI");
  assert.ok(marza, "MARZA-Z-KRVI must exist in books.json");
  assert.match(marza.description, /dostupné cez Gumroad za 9,98 €;/u);
  assert.doesNotMatch(marza.description, /20 €/u);
  assert.ok(
    docxRemovalMigration.includes(marza.description),
    "SQL migration must contain the exact JSON description of Marža z krvi",
  );
  assert.match(docxRemovalMigration, /WHERE isbn = 'MARZA-Z-KRVI'/u);
  assert.match(docxRemovalMigration, /NOT \(description <=>/u);
  assert.ok(
    docxRemovalMigration.indexOf("CREATE TABLE IF NOT EXISTS") <
      docxRemovalMigration.indexOf("\nSTART TRANSACTION;"),
    "backup table must be created before the transaction starts",
  );
});
