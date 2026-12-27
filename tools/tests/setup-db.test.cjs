const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { test } = require("node:test");

const root = resolve(__dirname, "../..");
const books = JSON.parse(readFileSync(join(root, "data/books.json"), "utf8"));

function runSetup(t, mode, catalog = books) {
  const temp = mkdtempSync(join(tmpdir(), "books-setup-"));
  t.after(() => rmSync(temp, { force: true, recursive: true }));
  for (const dir of ["includes", "data"]) mkdirSync(join(temp, dir));
  copyFileSync(join(root, "setup_db.php"), join(temp, "setup_db.php"));
  writeFileSync(join(temp, "data", "books.json"), JSON.stringify(catalog));
  writeFileSync(
    join(temp, "includes", "functions.php"),
    String.raw`<?php
function getDbConnection() {
    return getenv('SETUP_FIXTURE') === 'offline' ? null : new SetupFixture();
}

class SetupFixture {
    public $pending = [];
    public $stored = [];
    public $inserted = 0;
    public $rollbacks = 0;
    public $locked = false;
    public $inTransaction = false;

    function exec($sql) {
        if (!$this->locked || $this->inTransaction) {
            throw new LogicException('Schema and session setup require the lock, outside the seed transaction.');
        }
    }

    function query($sql) {
        if (str_contains($sql, 'GET_LOCK')) {
            $this->locked = getenv('SETUP_FIXTURE') !== 'lock-timeout';
            return new FixtureResult((int)$this->locked);
        }
        if (!$this->locked) throw new LogicException('Query without lock.');
        if (str_contains($sql, 'COUNT(*)')) {
            return new FixtureResult(getenv('SETUP_FIXTURE') === 'existing' ? 1 : 0);
        }
        if (str_contains($sql, 'information_schema.TABLES')) {
            return new FixtureResult(getenv('SETUP_FIXTURE') === 'legacy-engine' ? 'MyISAM' : 'InnoDB');
        }
        return new FixtureResult(['Type' => 'varchar(255)']);
    }

    function prepare($sql) {
        return $this;
    }

    function beginTransaction() {
        $this->inTransaction = true;
    }

    function execute($row) {
        if (!$this->inTransaction) throw new LogicException('Insert outside transaction.');
        if ($this->inserted === 1 && getenv('SETUP_FIXTURE') === 'second-insert-fails') {
            throw new PDOException('Synthetic failure');
        }
        $this->inserted++;
        $this->pending[] = $row;
    }

    function commit() {
        $this->stored = $this->pending;
        $this->pending = [];
        $this->inTransaction = false;
    }

    function inTransaction() {
        return $this->inTransaction;
    }

    function rollBack() {
        $this->pending = [];
        $this->inTransaction = false;
        $this->rollbacks++;
    }

    function __destruct() {
        $covers = array_column($this->stored, ':cover_image');
        file_put_contents('state.json', json_encode([
            'inserted' => $this->inserted,
            'stored' => count($this->stored),
            'rollbacks' => $this->rollbacks,
            'oversizedCovers' => count(array_filter($covers, fn($cover) => strlen($cover) > 255)),
            'nonemptyCovers' => count(array_filter($covers)),
        ]));
    }
}

class FixtureResult {
    function __construct(private mixed $value) {}
    function fetch() { return $this->value; }
    function fetchColumn() { return $this->value; }
}
`,
  );
  const result = spawnSync("php", ["setup_db.php"], {
    cwd: temp,
    encoding: "utf8",
    env: { ...process.env, SETUP_FIXTURE: mode },
  });
  assert.ifError(result.error);
  const state =
    mode === "offline"
      ? null
      : JSON.parse(readFileSync(join(temp, "state.json"), "utf8"));
  return { ...result, state };
}

test("setup seeds the whole catalog, omitting only covers too long for the legacy column", (t) => {
  const result = runSetup(t, "fresh");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.state.stored, books.length);
  assert.equal(result.state.oversizedCovers, 0);
  assert.equal(
    result.state.nonemptyCovers,
    books.filter((book) => book.cover_image && book.cover_image.length <= 255)
      .length,
  );
  assert.match(result.stdout, /Omitted 11 covers/);
});

test("setup rolls back the first insert when a later insert fails", (t) => {
  const result = runSetup(t, "second-insert-fails");
  assert.equal(result.status, 1);
  assert.equal(result.state.inserted, 1);
  assert.equal(result.state.stored, 0);
  assert.equal(result.state.rollbacks, 1);
});

test("setup leaves a populated database alone and fails if a lock or connection is unavailable", (t) => {
  const existing = runSetup(t, "existing");
  assert.equal(existing.status, 0);
  assert.equal(existing.state.inserted, 0);
  const locked = runSetup(t, "lock-timeout");
  assert.equal(locked.status, 1);
  assert.equal(locked.state.inserted, 0);
  assert.equal(runSetup(t, "offline").status, 1);
});

test("setup rejects invalid seed records without retaining preceding rows", (t) => {
  const result = runSetup(t, "fresh", [books[0], {}]);
  assert.equal(result.status, 1);
  assert.equal(result.state.inserted, 1);
  assert.equal(result.state.stored, 0);
  assert.equal(result.state.rollbacks, 1);
});

test("setup rejects an empty legacy table whose inserts cannot roll back", (t) => {
  const result = runSetup(t, "legacy-engine");
  assert.equal(result.status, 1);
  assert.equal(result.state.inserted, 0);
});
