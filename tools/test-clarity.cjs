const vm = require("node:vm");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const code = fs.readFileSync(
  __dirname + "/../assets/js/clarity-consent.js",
  "utf8",
);

function run({
  path = "/",
  query = "",
  stored = null,
  external = false,
  custom404 = false,
  manualPrompt = false,
  writeFails = false,
  protocol = "",
} = {}) {
  const elements = [];
  const events = {};
  const docEvents = {};
  const cookies = [];
  let activeElement = null;
  const make = (tag) => ({
    tag,
    focused: false,
    style: {},
    focus() {
      if (activeElement && activeElement !== this) {
        activeElement.focused = false;
      }
      this.focused = true;
      activeElement = this;
    },
    children: [],
    dataset: {},
    attrs: {},
    setAttribute(k, v) {
      this.attrs[k] = v;
      this[k] = v;
    },
    removeAttribute(k) {
      delete this.attrs[k];
      delete this[k];
    },

    appendChild(e) {
      this.children.push(e);
      e.parent = this;
      elements.push(e);
    },
    append(...es) {
      es.forEach((e) => this.appendChild(e));
    },
    addEventListener(k, fn) {
      this[k] = fn;
    },
    remove() {
      this.removed = true;
    },
    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parent;
      }
      return false;
    },
    querySelector() {
      return this.children.find((c) => c.tag === "button") || { focus() {} };
    },
    querySelectorAll(sel) {
      const wantLink = String(sel).includes("a[href]");
      const wantButton = String(sel).includes("button");
      return this.children.filter((c) => {
        if (wantLink && c.tag === "a") return true;
        if (wantButton && c.tag === "button") return true;
        return false;
      });
    },
  });
  const head = make("head");
  const body = make("body");
  const byId = {};
  if (custom404) {
    byId["not-found-heading"] = make("h1");
  }
  let value = stored;
  let reloads = 0;
  let now = Date.now();
  let nextTimer = 0;
  const timers = new Map();
  const document = {
    currentScript: {
      dataset: {
        project: "abc123",
        consent: external ? "external" : "",
        paths: "/,/index.php,/catalog,/privacy,/privacy.php",
        prompt: manualPrompt ? "manual" : "",
        css: "https://example.com/js/clarity-consent.css?v=42",
      },
      src: "https://example.com/js/clarity-consent.js?v=99",
    },
    head,
    body,
    visibilityState: "visible",
    documentElement: { lang: "sk", style: {} },
    createElement: make,
    getElementById(id) {
      return byId[id] || null;
    },
    querySelector() {
      return null;
    },
    addEventListener(k, fn) {
      docEvents[k] = fn;
    },
    removeEventListener(k) {
      delete docEvents[k];
    },
    get cookie() {
      return "";
    },
    set cookie(c) {
      cookies.push(c);
    },
    get activeElement() {
      return activeElement;
    },
  };
  const window = {
    addEventListener(k, fn) {
      events[k] = fn;
    },
  };
  const location = {
    pathname: path,
    search: query,
    hostname: "sub.example.com",
    protocol,
    reload() {
      reloads++;
    },
  };
  vm.runInNewContext(code, {
    document,
    window,
    location,
    localStorage: {
      getItem() {
        return value;
      },
      setItem(k, v) {
        if (writeFails) throw new Error("storage quota exceeded");
        value = v;
      },
      removeItem() {
        value = null;
      },
    },
    URL,
    URLSearchParams,
    Date: { now: () => now },
    setTimeout(callback, delay) {
      timers.set(++nextTimer, { callback, delay });
      return nextTimer;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
  });
  return {
    elements,
    events,
    docEvents,
    timers,
    advanceTime(elapsed) {
      now += elapsed;
    },
    window,
    body,
    documentElement: document.documentElement,
    cookies,
    get reloads() {
      return reloads;
    },
    get value() {
      return value;
    },
    replaceStored(next) {
      value = next;
    },
    scripts: () => elements.filter((e) => e.tag === "script"),
    dialog: () =>
      elements.find((e) => e.tag === "section" && !e.removed) || null,
  };
}

let s = run();
assert.equal(s.scripts().length, 0);
assert.equal(
  s.elements.find((e) => e.tag === "link").href,
  "https://example.com/js/clarity-consent.css?v=42",
);
assert.equal(s.dialog().attrs["aria-modal"], "true");
{
  const backdrop = s.elements.find(
    (e) => e.className === "clarity-consent-backdrop",
  );
  assert.ok(backdrop, "modal backdrop should block pointer events to the page");
  assert.equal(backdrop.attrs["aria-hidden"], "true");
}
assert.equal(
  s.elements.find((e) => e.textContent === "Nastavenia analytiky").attrs[
    "aria-haspopup"
  ],
  "dialog",
);
assert.equal(
  s.elements.find((e) => e.textContent === "Nastavenia analytiky").attrs[
    "aria-expanded"
  ],
  "true",
);
assert.equal(
  s.elements.find((e) => e.textContent === "Odmietnuť").focused,
  true,
  "first prompt must move focus into the modal behind the backdrop",
);
assert.equal(
  s.body.style.overflow,
  "hidden",
  "open dialog must lock page scroll",
);
assert.equal(s.documentElement.style.overflow, "hidden");
let accept = s.elements.find((e) => e.textContent === "Povoliť analytiku");
accept.click();
const settingsBtn = s.elements.find(
  (e) => e.textContent === "Nastavenia analytiky",
);
assert.equal(settingsBtn.attrs["aria-expanded"], "false");
assert.equal(settingsBtn.attrs["aria-controls"], undefined);
assert.equal(settingsBtn.focused, true);
assert.equal(
  s.body.style.overflow,
  "",
  "closing the dialog must restore page scroll",
);
assert.equal(s.documentElement.style.overflow, "");
assert.equal(s.scripts().length, 1);
assert.equal(s.scripts()[0].src, "https://www.clarity.ms/tag/abc123");
assert.equal(s.body["data-clarity-mask"], "true");
assert.equal(s.window.clarity.q[0][1].ad_Storage, "denied");

s.elements.find((e) => e.textContent === "Nastavenia analytiky").click();
s.elements
  .filter((e) => e.textContent === "Odmietnuť")
  .at(-1)
  .click();
assert.equal(s.reloads, 1);
assert.equal(JSON.parse(s.value).granted, false);
assert.ok(s.cookies.some((c) => c.includes("Domain=.example.com")));
assert.ok(
  s.cookies.some((c) => c.includes("Expires=Thu, 01 Jan 1970 00:00:00 GMT")),
);
assert.ok(
  s.cookies.every((c) => !c.includes("Secure")),
  "a non-HTTPS page must keep the non-Secure deletion",
);

const validGrant = JSON.stringify({
  granted: true,
  expires: Date.now() + 10000,
});
s = run({ stored: validGrant, writeFails: true });
s.elements.find((e) => e.textContent === "Nastavenia analytiky").click();
s.dialog()
  .children.find((e) => e.textContent === "Odmietnuť")
  .click();
assert.equal(s.value, null, "failed writes must not retain a stored grant");
assert.equal(s.reloads, 1);
assert.equal(run({ stored: s.value }).scripts().length, 0);

for (const notify of [
  (site) => site.events.storage({ key: null }),
  (site) => site.events.pageshow({ persisted: true }),
]) {
  s = run({ stored: validGrant });
  s.replaceStored(null);
  notify(s);
  assert.equal(s.window.clarity.q.at(-1)[1].analytics_Storage, "denied");
  assert.equal(s.reloads, 1);
  assert.ok(s.cookies.some((cookie) => cookie.startsWith("_clck=;")));
}

s = run();
s.replaceStored(
  JSON.stringify({ granted: "yes", expires: Date.now() + 10000 }),
);
s.events.storage({ key: "clarity-consent-v1-abc123" });
assert.equal(s.scripts().length, 0, "storage events require explicit consent");
assert.ok(s.dialog());

s = run({ protocol: "https:" });
s.elements.find((e) => e.textContent === "Odmietnuť").click();
assert.ok(
  s.cookies.some((c) => c.startsWith("_clck=;") && c.includes("; Secure")),
);
assert.ok(
  s.cookies.some(
    (c) =>
      c.startsWith("_clck=;") &&
      c.includes("Expires=Thu, 01 Jan 1970 00:00:00 GMT") &&
      !c.includes("Secure"),
  ),
  "HTTPS must still send the non-Secure deletion used by current Clarity cookies",
);
assert.ok(
  s.cookies.some(
    (c) => c.includes("Domain=.example.com") && c.includes("; Secure"),
  ),
);

s = run();
s.elements.find((e) => e.textContent === "Odmietnuť").click();
assert.equal(s.scripts().length, 0);
assert.equal(
  s.elements.find((e) => e.textContent === "Nastavenia analytiky").focused,
  true,
);

s = run();
s.docEvents.keydown({ key: "Escape", preventDefault() {} });
assert.equal(JSON.parse(s.value).granted, false);
assert.equal(s.scripts().length, 0);

s = run();
s.elements.find((e) => e.className === "clarity-consent-backdrop").click();
assert.equal(JSON.parse(s.value).granted, false);
assert.equal(s.dialog(), null);

s = run({
  stored: JSON.stringify({ granted: true, expires: Date.now() + 10000 }),
});
assert.equal(s.scripts().length, 1);
s.elements.find((e) => e.textContent === "Nastavenia analytiky").click();
assert.ok(s.dialog());
s.docEvents.keydown({ key: "Escape", preventDefault() {} });
assert.equal(s.dialog(), null);
assert.equal(JSON.parse(s.value).granted, true);
assert.equal(s.reloads, 0);

s = run({
  stored: JSON.stringify({ granted: true, expires: Date.now() + 10000 }),
});
s.elements.find((e) => e.textContent === "Nastavenia analytiky").click();
assert.ok(s.dialog());
s.elements.find((e) => e.className === "clarity-consent-backdrop").click();
assert.equal(s.dialog(), null);
assert.equal(JSON.parse(s.value).granted, true);
assert.equal(s.reloads, 0);

s = run({
  stored: JSON.stringify({ granted: true, expires: Date.now() + 10000 }),
});
s.elements.find((e) => e.textContent === "Nastavenia analytiky").click();
{
  const dialog = s.dialog();
  const link = dialog.children.find((c) => c.tag === "a");
  const decline = dialog.children.find(
    (c) => c.tag === "button" && c.textContent === "Odmietnuť",
  );
  const allow = dialog.children.find(
    (c) => c.tag === "button" && c.textContent === "Povoliť analytiku",
  );
  let prevented = 0;
  const tab = (shiftKey) =>
    s.docEvents.keydown({
      key: "Tab",
      shiftKey,
      preventDefault() {
        prevented += 1;
      },
    });
  // show(true) already focused Decline; Tab in the middle must not trap.
  assert.equal(decline.focused, true);
  prevented = 0;
  tab(false);
  assert.equal(prevented, 0);
  allow.focus();
  tab(false);
  assert.equal(link.focused, true);
  assert.equal(prevented, 1);
  link.focus();
  tab(true);
  assert.equal(allow.focused, true);
  // Settings button sits outside the dialog; Tab must re-enter at the link.
  const settings = s.elements.find(
    (e) => e.textContent === "Nastavenia analytiky",
  );
  settings.focus();
  prevented = 0;
  tab(false);
  assert.equal(link.focused, true);
  assert.equal(prevented, 1);
}

for (const path of ["/login.php", "/calculator.php", "/admin.php"])
  assert.equal(run({ path }).elements.length, 0);
assert.equal(run({ path: "/this-path-does-not-exist" }).elements.length, 0);
const errorPage = { path: "/this-path-does-not-exist", custom404: true };
s = run(errorPage);
assert.equal(s.dialog(), null, "a 404 does not interrupt recovery");
s.elements.find((e) => e.textContent === "Nastavenia analytiky").click();
s.dialog()
  .children.find((e) => e.textContent === "Povoliť analytiku")
  .click();
assert.equal(JSON.parse(s.value).granted, true);
assert.equal(s.dialog(), null);
assert.equal(s.scripts().length, 0, "analytics never loads on a 404");
assert.equal(run({ ...errorPage, stored: s.value }).scripts().length, 0);
assert.equal(run({ stored: s.value }).scripts().length, 1);
const policyPage = { path: "/privacy", manualPrompt: true };
s = run(policyPage);
assert.equal(s.dialog(), null, "the policy is readable before consent");
assert.equal(s.scripts().length, 0);
s.elements.find((e) => e.textContent === "Nastavenia analytiky").click();
assert.ok(s.dialog(), "analytics settings stay available on the policy page");
assert.equal(run({ ...policyPage, stored: validGrant }).scripts().length, 1);
assert.ok(
  run({ path: "/catalog/" }).dialog(),
  "public routes allow a trailing slash",
);
s = run({ ...policyPage, path: "/privacy/" });
assert.equal(s.dialog(), null);
assert.ok(s.elements.some((e) => e.textContent === "Nastavenia analytiky"));
assert.equal(run({ path: "/catalog//" }).elements.length, 0);
assert.equal(run({ query: "?token=private" }).elements.length, 0);
assert.equal(run({ query: "?access_token=x" }).elements.length, 0);
assert.ok(
  run({ query: "?utm_source=newsletter" }).elements.length > 0,
  "marketing params must not disable the consent UI",
);
assert.ok(
  run({ query: "?lang=en&gclid=abc&page=2" }).elements.length > 0,
  "ordinary nav and ad params must keep consent available",
);
s = run({
  stored: JSON.stringify({ granted: true, expires: Date.now() - 1 }),
});
assert.equal(s.scripts().length, 0);
s = run({
  stored: JSON.stringify({ granted: true, expires: Date.now() + 10000 }),
});
assert.equal(s.scripts().length, 1);
s = run({
  stored: JSON.stringify({ granted: true, expires: Date.now() + 10000 }),
});
assert.equal(s.timers.size, 1);
s.advanceTime(10001);
[...s.timers.values()][0].callback();
assert.equal(s.reloads, 1, "expiry stops analytics in an open tab");
assert.equal(s.timers.size, 0);
assert.equal(s.window.clarity.q.at(-1)[1].analytics_Storage, "denied");

s = run({
  stored: JSON.stringify({
    granted: true,
    expires: Date.now() + 180 * 86400000,
  }),
});
assert.equal([...s.timers.values()][0].delay, 2147483647);
s.advanceTime(2147483647);
[...s.timers.values()][0].callback();
assert.equal(s.reloads, 0, "a timer checkpoint must preserve a valid grant");
assert.equal(s.timers.size, 1);
s.advanceTime(180 * 86400000);
s.docEvents.visibilitychange();
assert.equal(
  s.reloads,
  1,
  "a resumed tab rechecks expiry before the timer fires",
);

s = run({ external: true });
assert.equal(s.scripts().length, 0);
s.events["site:analytics-consent"]({ detail: true });
s.events["site:analytics-consent"]({ detail: true });
assert.equal(s.scripts().length, 1);
s.events["site:analytics-consent"]({ detail: false });
assert.equal(s.reloads, 1);

console.log(
  "PASS: consent gating, Escape/a11y, project ID, masking, revocation, cookies, expiry, duplicate prevention, private paths, tokens, UTM allow, and branded 404.",
);
