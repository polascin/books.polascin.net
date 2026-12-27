#!/usr/bin/env bash
# Scan additions and protected filenames without logging credential values.
set -euo pipefail

patterns='(DB_PASS(WORD)?|DB_USER|API_KEY|API_SECRET|SECRET_KEY|APP_SECRET|AUTH_TOKEN|ACCESS_TOKEN|PRIVATE_KEY)=[^$#[:space:]]|BEGIN ([A-Z0-9]+ )*PRIVATE KEY|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{82}|sk_live_[A-Za-z0-9]{20,}|xox[baprs]-[0-9A-Za-z_-]{10,}'

# Backticks in the sed pattern are literal Markdown delimiters.
# shellcheck disable=SC2016
scan_content() {
    # Git adds one leading '+' to each added line. Track hunks so additions
    # starting with '++' are scanned too. Keep diagnostics free of matches.
    awk '/^diff --git / { hunk=0 } /^@@ / { hunk=1 } hunk && /^\+/ { print substr($0, 2) }' |
        sed -E 's/`(DB_PASS|DB_PASSWORD|DB_USER|API_KEY|API_SECRET|SECRET_KEY|APP_SECRET|AUTH_TOKEN|ACCESS_TOKEN|PRIVATE_KEY)=`/`\1`/g' |
        # Historical scanners quoted their own regex literals in Shell/YAML.
        # Remove those precise literals while inspecting the rest of each line.
        sed -E "s/'(DB_PASS|DB_PASSWORD|DB_USER|API_KEY|API_SECRET|SECRET_KEY|APP_SECRET|AUTH_TOKEN|ACCESS_TOKEN|PRIVATE_KEY)=[[]\^[$]#(\[\:space\:\])?[]]'//g" |
        awk -v patterns="$patterns" '
            $0 ~ patterns { found=1 }
            END {
                if (found) {
                    print "Secret scan blocked: possible credential in added content." > "/dev/stderr"
                    exit 1
                }
            }'
}

scan_names() {
    local file found=0
    while IFS= read -r -d '' file; do
        case "${file##*/}" in
            .env.example) ;;
            .env|.env.*|*.pem|*.key|*.p12|*.pfx|*.jks|*.keystore|id_rsa|id_dsa|id_ecdsa|id_ed25519|*.secrets|secrets.json|secrets.yml|secrets.yaml|credentials.json|service-account*.json)
                # Keep reading to avoid SIGPIPE changing the scan result.
                found=1 ;;
        esac
    done
    if [[ "$found" == 1 ]]; then
        printf '%s\n' 'Secret scan blocked: a protected filename was added or changed.' >&2
        return 1
    fi
}

git rev-parse --is-inside-work-tree >/dev/null
cd "$(git rev-parse --show-toplevel)"
# The example contains intentional placeholder assignments.
content_paths=(-- . ':(exclude,top).env.example')
case "${1:-}" in
    --staged)
        git diff --cached --no-renames --name-only --diff-filter=ACMT -z -- | scan_names
        git diff --cached --no-renames --no-ext-diff --no-textconv --no-color "${content_paths[@]}" | scan_content
        ;;
    --commits)
        [[ $# == 2 ]] || exit 2
        git log --diff-merges=first-parent --no-renames --format= --name-only --diff-filter=ACMT -z --end-of-options "$2" -- | scan_names
        git log --diff-merges=first-parent --no-renames --format= -p --no-ext-diff --no-textconv --no-color --end-of-options "$2" "${content_paths[@]}" | scan_content
        ;;
    *)
        printf '%s\n' 'Usage: bash tools/scan-secrets.sh --staged | --commits <revision-or-range>' >&2
        exit 2
        ;;
esac
