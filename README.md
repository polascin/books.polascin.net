# books.polascin.net

Portfolio of books by Dr. Lubomir Polascin — a PHP/MariaDB catalogue site.

---

## Local setup

### 1. Clone and configure the environment

```bash
git clone https://github.com/polascin/books.polascin.net.git
cd books.polascin.net

# Copy the example env file and fill in your real credentials.
# Never commit .env – it is excluded by .gitignore.
cp .env.example .env
$EDITOR .env
```

`.env` keys:

| Key         | Description                                                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `DB_HOST`   | Database hostname (usually `localhost`)                                                                                      |
| `DB_PORT`   | MySQL/MariaDB port (usually `3306`)                                                                                          |
| `DB_NAME`   | Database name                                                                                                                |
| `DB_USER`   | Database user                                                                                                                |
| `DB_PASS`   | Database password                                                                                                            |
| `SITE_URL`  | Canonical base URL, no trailing slash, e.g. `https://books.polascin.net`                                                     |
| `APP_DEBUG` | `true` shows PHP errors in the browser. Leave `false` in production - traces expose absolute server paths. Absent means off. |

### 2. Install the Git hooks

Run once after cloning so secret-blocking hooks are active on your machine:

```bash
bash hooks/install.sh
```

This copies `hooks/pre-commit` and `hooks/pre-push` into `.git/hooks/` and marks them executable.

### 3. Create the database

```bash
php setup_db.php
```

Use a dedicated database for local setup. The script serializes setup runs,
checks for missing columns and seeds an empty catalog in one transaction. If a
row fails, the seed transaction rolls back and the command exits nonzero. On
the legacy `VARCHAR(255)` schema, oversized cover values stay in the JSON file
and the database stores an empty cover value for those entries.

### 4. Build the front-end assets

The site serves fonts and Tailwind from its own origin. Microsoft Clarity
loads after a visitor grants optional analytics consent. Both build outputs
are committed. You only need Node when changing the assets.

```bash
npm ci                # installs exactly what package-lock.json pins

# Rebuild the Tailwind bundle after adding/removing classes in any .php file.
npm run build:css     # -> assets/css/tailwind.css

# Re-download the web fonts (rarely needed).
npm run fonts         # -> assets/fonts/*.woff2 + assets/css/fonts.css
```

- **Tailwind is pinned to v3.4.17** on purpose: it matches what
  `cdn.tailwindcss.com` used to serve. Upgrading to v4 changes the default
  border colour, the `shadow`/`rounded` scale names and ring widths, which
  would silently restyle the site.
- The `content` globs in `tailwind.config.js` decide which classes survive
  purging. A class that only ever exists as a runtime-built string must be
  added to the globs or safelisted, or it will be purged.
- CI rebuilds the bundle on every push and **fails if the committed
  `assets/css/tailwind.css` is stale**, so a forgotten rebuild cannot reach
  production.
- Fonts are marked `binary` in `.gitattributes`; without that, `core.autocrlf`
  would corrupt the `.woff2` files on Windows.
- `package-lock.json` is **committed**, and both CI and the instructions above
  use `npm ci`. Without the lockfile a transitive dependency could change the
  generated bundle byte-for-byte and fail the drift check on an unrelated push.
- Stylesheets and scripts are emitted through `assetUrl()`
  ([includes/functions.php](includes/functions.php)), which appends
  `?v=<mtime>`. That is what makes the long `Cache-Control` lifetimes in
  `.htaccess` safe: a rebuilt file gets a new URL and reaches visitors at once.

---

## Security

### Environment variables

- Credentials live **only** in `.env` (gitignored).
- `.env.example` contains safe placeholder values — commit changes there when new variables are added.
- The application loads `.env` via `loadEnv()` in `includes/functions.php`; no third-party dotenv library is required.

### Secret-blocking Git hooks

`hooks/pre-commit` blocks:

- Files whose names match known secret patterns (`.env`, `*.pem`, `*.key`, `id_rsa`, …)
- Staged content containing credential patterns (`DB_PASS=`, `API_KEY=`, AWS/GCP/GitHub/Stripe key patterns)

The hooks share `tools/scan-secrets.sh`. Pre-commit scans the staged index.
Pre-push scans the introduced commits and rejects the push if the revision
range cannot be read. To run the same checks locally:

```bash
bash tools/scan-secrets.sh --staged
bash tools/scan-secrets.sh --commits origin/main..HEAD
```

The scanner reports the type of check that failed. It omits matching values
from terminal output and CI logs.

### HTTP security headers

`.htaccess` sets `X-Frame-Options`, `X-Content-Type-Options`, HSTS,
`Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`,
`X-Permitted-Cross-Domain-Policies` and a Content Security Policy without
`'unsafe-inline'`. The site serves its styles, fonts and application scripts
locally. The policy permits Microsoft Clarity resources for visitors who
enable optional analytics.

`includes/`, `data/`, `tools/` and `hooks/` are blocked from the web by their
own `.htaccess` files plus a `RedirectMatch`/`RewriteRule` fallback in the root
`.htaccess`.

### Auditing

[.audit.md](.audit.md) is the audit checklist and the log of completed runs;
[.doaudit.md](.doaudit.md) is the repeatable procedure (audit → fix → verify →
record). Neither is deployed — both are listed in `.deployignore`.

### GitHub Actions CI

`.github/workflows/secret-scan.yml` runs the same scanner on every push and
pull request, including changes submitted without local hooks. For a new branch
it scans the reachable history. The scanner accepts empty assignments inside
Markdown code spans and checks the rest of each line.
`tools/tests/secret-scan.test.cjs` exercises the staged scan with synthetic
fixtures and verifies that unreadable revision ranges fail.

`.github/workflows/deploy.yml` runs a `validate` job first — `php -l` over every
tracked PHP file, `node --check` over the scripts, and a rebuild of the Tailwind
bundle that fails if the committed `assets/css/tailwind.css` is stale — and only
then rsyncs to the web root and smoke-tests the live pages.

### If a secret is accidentally committed

1. **Rotate the credential immediately** — assume it is compromised.
2. Remove the value from the source file.
3. Rewrite history to purge it from all commits:
   ```bash
   git filter-branch --force --index-filter \
     "git rm --cached --ignore-unmatch path/to/file" \
     --prune-empty --tag-name-filter cat -- --all
   ```
   Or use [`git-filter-repo`](https://github.com/newren/git-filter-repo) (faster, preferred).
4. Clean local refs and force-push:
   ```bash
   git for-each-ref --format='delete %(refname)' refs/original | git update-ref --stdin
   git reflog expire --expire=now --all
   git gc --prune=now --aggressive
   git push origin --force main
   ```
5. Notify any collaborators to re-clone or hard-reset their local copies.
