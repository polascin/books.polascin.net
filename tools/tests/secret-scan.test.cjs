const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require("node:fs");
const { tmpdir } = require("node:os");
const { dirname, join, resolve } = require("node:path");
const { test } = require("node:test");

const root = resolve(__dirname, "../..");
const scanner = join(root, "tools", "scan-secrets.sh");
const bash =
  process.platform === "win32"
    ? resolve(
        process.env.ProgramFiles || "C:\\Program Files",
        "Git",
        "bin",
        "bash.exe",
      )
    : "bash";

test("deployment excludes local environment files and private key containers", () => {
  const exclusions = readFileSync(join(root, ".deployignore"), "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim());
  for (const pattern of [
    ".env",
    ".env.*",
    "*.pem",
    "*.key",
    "*.p12",
    "*.pfx",
  ]) {
    assert.ok(
      exclusions.includes(pattern),
      `Missing deploy exclusion: ${pattern}`,
    );
  }
});

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "books-secret-scan-"));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  execFileSync("git", ["init", "-q"], { cwd });
  return (contents, expected, file = "fixture.md") => {
    const path = join(cwd, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents + "\n");
    execFileSync("git", ["add", "--force", "--", file], { cwd });
    const result = spawnSync(bash, [scanner, "--staged"], {
      cwd,
      encoding: "utf8",
    });
    assert.ifError(result.error);
    assert.equal(result.status, expected);
    if (expected === 1) {
      assert.match(result.stderr, /Secret scan blocked/);
      assert.ok(
        !result.stderr.includes(contents),
        "must not log the added line",
      );
      assert.ok(!result.stderr.includes("synthetic-fixture-value"));
    }
    execFileSync("git", ["rm", "--cached", "--force", "--", file], { cwd });
  };
}

test("secret scan accepts empty-assignment documentation", (t) => {
  const line = readFileSync(join(root, "README.md"), "utf8")
    .split(/\r?\n/u)
    .find((value) =>
      value.includes("Staged content containing credential patterns"),
    );
  assert.ok(line);
  fixture(t)(line, 0);
});

test("secret scan rejects assignments beside or inside Markdown", (t) => {
  const check = fixture(t);
  for (const key of [
    "DB_PASS",
    "DB_PASSWORD",
    "DB_USER",
    "API_KEY",
    "API_SECRET",
    "SECRET_KEY",
    "APP_SECRET",
    "AUTH_TOKEN",
    "ACCESS_TOKEN",
    "PRIVATE_KEY",
  ]) {
    const credential = `${key}=synthetic-fixture-value`;
    for (const input of [
      credential,
      `\`${credential}\``,
      `${key}=\`synthetic-fixture-value\``,
      `\`${key}=\` and ${credential}`,
    ]) {
      check(input, 1);
    }
    check(`\`${key}=\``, 0);
  }
});

test("secret scan preserves provider-key and private-key detection", (t) => {
  const check = fixture(t);
  for (const credential of [
    ["BEGIN", "RSA", "PRIVATE KEY"].join(" "),
    "AKIA" + "A".repeat(16),
    "AIza" + "A".repeat(35),
    "ghp_" + "a".repeat(36),
    "github_pat_" + "a".repeat(82),
    "sk_live_" + "a".repeat(20),
    "xoxb-" + "a".repeat(10),
  ]) {
    check(`++${credential}`, 1, "fixture.yml");
  }
});

test("secret scan checks nested filenames and never prints their values", (t) => {
  const check = fixture(t);
  check("synthetic-fixture-value", 1, "nested/.env.custom");
  check("example", 0, ".env.example");
});

test("secret scan fails closed for an unavailable commit range", () => {
  const result = spawnSync(
    bash,
    [scanner, "--commits", "HEAD..invalid-revision"],
    {
      cwd: root,
      encoding: "utf8",
    },
  );
  assert.ifError(result.error);
  assert.notEqual(result.status, 0);
});
