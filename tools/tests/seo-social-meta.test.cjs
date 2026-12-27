const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const root = resolve(__dirname, "../..");
const header = readFileSync(resolve(root, "includes/header.php"), "utf8");
const style = readFileSync(resolve(root, "assets/css/style.css"), "utf8");
const about = readFileSync(resolve(root, "about.php"), "utf8");

describe("social preview and skip-target meta", () => {
  it("declares square OG image dimensions for the author portrait", () => {
    assert.match(header, /og:image:width" content="256"/);
    assert.match(header, /og:image:height" content="256"/);
    assert.match(header, /twitter:card" content="summary"/);
    assert.doesNotMatch(header, /summary_large_image/);
  });

  it("provides accessible alt text for the social preview image", () => {
    assert.match(
      header,
      /\$pageImageAlt = \$pageImageAlt \?\? 'Portrait of Dr\. Lubomir Polascin'/,
    );
    assert.match(
      header,
      /og:image:alt" content="<\?php echo esc_html\(\$pageImageAlt\); \?>"/,
    );
    assert.match(
      header,
      /twitter:image:alt" content="<\?php echo esc_html\(\$pageImageAlt\); \?>"/,
    );
  });

  it("keeps skip-link and in-page anchors clear of the sticky header", () => {
    assert.match(
      style,
      /--site-header-scroll-margin:\s*calc\(9rem \+ env\(safe-area-inset-top,\s*0px\)\)/,
    );
    assert.match(
      style,
      /#main-content,\s*#home,\s*#legal-disclaimer,\s*#about,\s*#catalog,\s*\[id\^="book-"\]\s*\{[^}]*scroll-margin-top:\s*var\(--site-header-scroll-margin\)/s,
    );
  });

  it("pads the sticky header and skip-link for the top safe area", () => {
    assert.match(header, /viewport-fit=cover/);
    assert.match(
      style,
      /body\s*>\s*header\.sticky\s*\{[^}]*padding-top:\s*calc\(1rem \+ env\(safe-area-inset-top,\s*0px\)\)/s,
    );
    assert.match(
      style,
      /body\s*>\s*header\.sticky\s*\{[^}]*padding-left:\s*env\(safe-area-inset-left,\s*0px\)/s,
    );
    assert.match(
      style,
      /\.skip-link\s*\{[^}]*left:\s*max\(1rem,\s*env\(safe-area-inset-left,\s*0px\)\)[^}]*min-height:\s*2\.75rem/s,
    );
    assert.match(
      style,
      /#main-content\s*\{[^}]*padding-left:\s*env\(safe-area-inset-left,\s*0px\)[^}]*padding-right:\s*env\(safe-area-inset-right,\s*0px\)/s,
    );
    assert.match(
      style,
      /\.skip-link:focus-visible\s*\{[^}]*top:\s*env\(safe-area-inset-top,\s*0px\)/s,
    );
  });

  it("pads the footer for the bottom safe area", () => {
    assert.match(
      style,
      /body\s*>\s*footer\s*\{[^}]*padding-bottom:\s*calc\(2rem \+ env\(safe-area-inset-bottom,\s*0px\)\)[^}]*padding-left:\s*env\(safe-area-inset-left,\s*0px\)/s,
    );
  });

  it("keeps a visible focus ring on #main-content for keyboard skip-link use", () => {
    assert.match(
      style,
      /#main-content:focus:not\(:focus-visible\)\s*\{[^}]*outline:\s*none/s,
    );
    assert.match(
      style,
      /#main-content:focus-visible\s*\{[^}]*outline-offset:\s*-3px/s,
    );
    assert.doesNotMatch(style, /#main-content:focus\s*\{[^}]*outline:\s*none/s);
  });

  it("reveals the skip-link only under :focus-visible", () => {
    assert.match(
      style,
      /\.skip-link:focus-visible\s*\{[^}]*top:\s*env\(safe-area-inset-top/s,
    );
    assert.doesNotMatch(style, /\.skip-link:focus\s*\{[^}]*top:\s*0/s);
  });

  it("matches about portrait HTML size to the rendered 192px frame", () => {
    assert.match(about, /width="192" height="192"/);
  });

  it("escapes JSON-LD tags and skips a failed encode", () => {
    assert.match(
      header,
      /\$jsonLd = json_encode\(\$structuredData, JSON_UNESCAPED_UNICODE \| JSON_UNESCAPED_SLASHES \| JSON_HEX_TAG \| JSON_INVALID_UTF8_SUBSTITUTE \| JSON_PRETTY_PRINT\);/,
    );
    assert.match(header, /if \(is_string\(\$jsonLd\)\):/);
  });
});
