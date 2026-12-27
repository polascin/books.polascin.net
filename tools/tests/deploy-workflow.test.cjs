const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");

const workflow = readFileSync(
  resolve(__dirname, "../../.github/workflows/deploy.yml"),
  "utf8",
);

const guard =
  'if [[ ! "$PORT" =~ ^[1-9][0-9]{0,4}$ ]] || [[ "$PORT" -gt 65535 ]]; then';

test("DEPLOY_PORT is checked before ssh and rsync interpolate it", () => {
  const assignments = [...workflow.matchAll(/PORT="\$\{DEPLOY_PORT:-22\}"/g)];
  assert.equal(assignments.length, 2);
  for (const assignment of assignments) {
    const after = workflow.slice(assignment.index, assignment.index + 1600);
    const guardAt = after.indexOf(guard);
    const useAt = after.search(/-p ["']?\$PORT/);
    assert.ok(guardAt > 0, "numeric guard must follow the port assignment");
    assert.ok(useAt > guardAt, "guard must run before ssh receives the port");
  }
  assert.equal(workflow.split(guard).length - 1, 2);
});

test("the DEPLOY_PORT guard accepts only decimal TCP ports", () => {
  const script = `
    set -euo pipefail
    check() {
      DEPLOY_PORT="$1"
      PORT="\${DEPLOY_PORT:-22}"
      if [[ ! "$PORT" =~ ^[1-9][0-9]{0,4}$ ]] || [[ "$PORT" -gt 65535 ]]; then
        printf 'reject\\n'
      else
        printf 'ok %s\\n' "$PORT"
      fi
    }
    check "$1"
  `;
  const expect = (input, output) => {
    const actual = execFileSync("bash", ["-c", script, "check", input], {
      encoding: "utf8",
    });
    assert.equal(actual, output);
  };
  expect("", "ok 22\n");
  expect("22", "ok 22\n");
  expect("26650", "ok 26650\n");
  expect("65535", "ok 65535\n");
  expect("0", "reject\n");
  expect("08", "reject\n");
  expect("65536", "reject\n");
  expect("22;true", "reject\n");
  expect("-p 22", "reject\n");
  expect("22 ", "reject\n");
});

test("ssh and rsync destinations are guarded against a leading hyphen", () => {
  assert.match(
    workflow,
    /\[\[ "\$DEPLOY_USER" =~ \^\[A-Za-z0-9\._\]\[A-Za-z0-9\._-\]\*\$ \]\]/,
  );
  assert.match(
    workflow,
    /\[\[ "\$DEPLOY_HOST" =~ \^\[A-Za-z0-9\]\[A-Za-z0-9\.-\]\*\$ \]\]/,
  );
  assert.match(
    workflow,
    /-- "\$DEPLOY_USER@\$DEPLOY_HOST" "test -d '\$REMOTE_PATH'"/,
  );
  assert.match(
    workflow,
    /-- \.\/ "\$DEPLOY_USER@\$DEPLOY_HOST:\$REMOTE_PATH\/"/,
  );

  const script = `
    set -euo pipefail
    check() {
      local kind="\$1" value="\$2"
      if [[ "\$kind" == user ]]; then
        [[ "\$value" =~ ^[A-Za-z0-9._][A-Za-z0-9._-]*$ ]] || { printf 'reject\\n'; return; }
      else
        [[ "\$value" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ ]] || { printf 'reject\\n'; return; }
      fi
      printf 'ok\\n'
    }
    check "\$1" "\$2"
  `;
  const expect = (kind, input, output) => {
    const actual = execFileSync("bash", ["-c", script, "check", kind, input], {
      encoding: "utf8",
    });
    assert.equal(actual, output);
  };
  expect("user", "deploy", "ok\n");
  expect("user", "books.polascin.net", "ok\n");
  expect("host", "books.polascin.net", "ok\n");
  expect("host", "127.0.0.1", "ok\n");
  expect("user", "-rf", "reject\n");
  expect("user", "--delete", "reject\n");
  expect("user", "-oBatchMode", "reject\n");
  expect("host", "-rf", "reject\n");
  expect("host", "--delete", "reject\n");
  expect("host", ".hidden", "reject\n");
  expect("user", "", "reject\n");
  expect("host", "", "reject\n");
});
