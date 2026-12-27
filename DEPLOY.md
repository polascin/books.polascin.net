# Deploy – books.polascin.net

Automatické nasadenie cez GitHub Actions (`.github/workflows/deploy.yml`):
po každom pushi do `main` (alebo manuálne cez **Actions → Deploy → Run
workflow**) sa repozitár zosynchronizuje rsyncom do web rootu na WebSupport.
Súbory vylúčené v `.deployignore` sa nenasadzujú (vrátane `setup_db.php`);
`--delete` sa nepoužíva, takže serverové súbory mimo repozitára (databáza,
konfigurácia) zostávajú nedotknuté. Push s `[skip deploy]` v commit message
deploy preskočí.

`.deployignore` chráni aj lokálnu konfiguráciu `.env`, jej varianty a bežné
súbory s privátnymi kľúčmi pri prenose z pracovného adresára.

Pred nasadením beží job `validate`: `php -l` na všetkých sledovaných PHP
súboroch, `node --check` na skriptoch a prestavba Tailwind bundle, ktorá zlyhá,
ak je commitnutý `assets/css/tailwind.css` zastaraný. Po rsyncu prebehne smoke
test na `/`, `/privacy.php` a `/terms.php`.

> **Aktuálny stav (overené 2026-10-03): `DEPLOY_*` secrets nastavené sú**
> (pridané 2026-09-12), takže job `deploy` reálne beží — rsync na web root aj
> smoke test prebehli pri commite `d34977c`. Nasadenie cez push do `main` je
> teda plne funkčné; lokálny `post-commit` hook popísaný nižšie je druhá,
> nezávislá cesta, nie záloha jedinej.

Ak by secrets chýbali, deploy job sa iba preskočí s upozornením (workflow
nezlyhá) — tento stav platil do 2026-09-12.

## GitHub Secrets (Settings → Secrets and variables → Actions)

| Secret               | Popis                                                                                                          |
| -------------------- | -------------------------------------------------------------------------------------------------------------- |
| `DEPLOY_HOST`        | SSH host, napr. `shell.r1.websupport.sk`                                                                       |
| `DEPLOY_USER`        | SSH používateľ, napr. `uid58858`                                                                               |
| `DEPLOY_PORT`        | SSH port (WebSupport shell používa `26650`; predvolené `22`)                                                   |
| `DEPLOY_SSH_KEY`     | Celý obsah privátneho SSH kľúča                                                                                |
| `DEPLOY_KNOWN_HOSTS` | Host key servera (`ssh-keyscan -p <port> <host>`), formát `[host]:port`                                        |
| `DEPLOY_REMOTE_PATH` | Absolútna cesta k web rootu subdomény (pravdepodobne `…/polascin.net/sub/books` — overte vo WebSupport paneli) |

Workflow pred rsyncom overí, že vzdialený adresár existuje — pri zlej ceste
bezpečne zlyhá bez zápisu.

## Druhá, lokálna cesta nasadenia

Okrem GitHub Actions existuje **lokálny `post-commit` hook** v `.git/hooks/`
(`post-commit` → `deploy.sh`), ktorý po každom commite pushne branch a rovno
nahrá zmenené súbory cez SFTP. Nie je v repozitári — po novom klonovaní ho
treba nastaviť ručne a používa kľúč `~/.ssh/books_deploy`.

Do behu #1 auditu tento hook **nerešpektoval `.deployignore`** a filtroval len
`.claude/`, `.vscode/` a `.agents/` — na produkčný web root sa tak dostal
`setup_db.php`, interné `.md` dokumenty, CI konfigurácia aj vývojárske
nástroje. Odvtedy číta `.deployignore` rovnako ako rsync v CI.

Ak sa vylučovanie mení, treba ho overiť **v oboch** cestách — `.deployignore`
je spoločný zdroj pravdy, ale používajú ho dva nezávislé skripty.

## Lokálna cesta nasadenia (`tools/deploy.ps1`)

Lokálna náhrada workflow `.github/workflows/deploy.yml` pre Windows bez rsync
a bez WSL. Predvolene je to **plán**: nič sa nezapíše na server, kým sa nepridá
`-Apply`.

```powershell
.\tools\deploy.ps1            # validácia + zoznam zmien
.\tools\deploy.ps1 -Apply     # upload, overenie SHA-256, smoke test
```

Postup: `php -l`, `node --check`, `npm test`, kontrola aktuálnosti
`assets/css/tailwind.css` (prestavba do dočasného súboru a porovnanie SHA-256),
zoznam súborov z commitu (`-Ref`, predvolene `HEAD`) filtrovaný `.deployignore`,
porovnanie SHA-256 s web rootom, upload iba zmenených súborov cez tar stream po
SSH alias `websupport`, overenie hashov na serveri a smoke test `/`,
`/privacy.php`, `/terms.php`.

Nasadzuje sa snímka commitu z `git archive` (s vypnutým `core.autocrlf`), nie
pracovný strom. Server preto dostane presne commitnuté bajty: necommitnuté úpravy
sa nenasadia (skript na ne iba upozorní) a nastavenie `core.autocrlf=true` na
Windows nezmení konce riadkov z LF na CRLF. Pred nasadením teda treba commitnúť.

Čo lokálna cesta **nerobí** rovnako ako Actions:

- Nepoužíva `rsync`, takže neprenáša práva súborov; server dostane práva z tar
  archívu.
- Rovnako ako workflow nepoužíva `--delete`, takže súbory na serveri, ktoré
  v repozitári nie sú, zostávajú nedotknuté.
- Vyžaduje `node_modules` (testy a Tailwind), kým Actions ich inštaluje čerstvé.

Kým nie je lokálna cesta overená na produkcii, zostáva záväzná cesta cez
GitHub Actions podľa `.cursor/rules/commit-push-verify-deploy.mdc`.
