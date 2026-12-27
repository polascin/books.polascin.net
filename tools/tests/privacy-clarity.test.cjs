const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const root = resolve(__dirname, "../..");
const privacy = readFileSync(resolve(root, "privacy.php"), "utf8");
const terms = readFileSync(resolve(root, "terms.php"), "utf8");

describe("privacy policy aligns with Clarity consent UI", () => {
  it("keeps the policy readable before the visitor consents", () => {
    const render = (file) =>
      execFileSync("php", [file], { cwd: root, encoding: "utf8" });
    assert.match(
      render("privacy.php"),
      /data-privacy="\/privacy" data-prompt="manual"/,
    );
    assert.doesNotMatch(render("index.php"), /data-prompt="manual"/);
    execFileSync(process.execPath, [resolve(root, "tools/test-clarity.cjs")]);
  });

  it("names the privacy and terms sections from their visible headings", () => {
    assert.match(
      privacy,
      /<section[^>]*aria-labelledby="privacy-heading"[^>]*>[\s\S]*?<h1 id="privacy-heading"/,
    );
    assert.match(
      terms,
      /<section[^>]*aria-labelledby="terms-heading"[^>]*>[\s\S]*?<h1 id="terms-heading"/,
    );
    assert.doesNotMatch(privacy, /aria-label="Privacy Policy content"/);
    assert.doesNotMatch(terms, /aria-label="Terms of Use content"/);
  });

  it("describes the analytics consent prompt, not the removed cookie banner", () => {
    assert.match(privacy, /analytics consent prompt/i);
    assert.doesNotMatch(privacy, /cookie consent banner/i);
  });

  it("documents Clarity gating, masking and withdrawal", () => {
    assert.match(privacy, /Microsoft Clarity/);
    assert.match(privacy, /Allow analytics/);
    assert.match(privacy, /Error pages are excluded\./);
    assert.match(privacy, /Analytics settings/);
    assert.match(privacy, /masked text/i);
    assert.match(privacy, /_clck/);
    assert.match(privacy, /_clsk/);
    assert.match(privacy, /data portability/);
    assert.match(privacy, /object to processing/);
    assert.match(privacy, /withdraw consent at any time/i);
  });

  it("styles Microsoft Clarity external references like other policy links", () => {
    assert.match(
      privacy,
      /href="https:\/\/privacy\.microsoft\.com\/privacystatement"[^>]*class="[^"]*focus:ring-2/,
    );
    assert.match(
      privacy,
      /href="https:\/\/learn\.microsoft\.com\/en-us\/clarity\/setup-and-installation\/clarity-cookies"[^>]*class="[^"]*focus:ring-2/,
    );
    assert.match(privacy, /Last Updated:<\/strong> December 14, 2026/);
    assert.match(
      privacy,
      /Under the GDPR, you have the following rights in relation to personal data processed through this website/,
    );
    assert.doesNotMatch(privacy, /accessing European infrastructure/);
  });
});
