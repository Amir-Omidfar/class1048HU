#!/bin/bash
# Runs all the tests on this computer. Do this before merging a pull request.
#   ./test.sh           everything, about 2 minutes
#   ./test.sh api       only the API, about 15 seconds
#   ./test.sh browser   only the site, in Chrome and Safari's engine
cd "$(dirname "$0")" || exit 1

stop() {
  printf '\n❌ %b\n\n' "$1"
  exit 1
}

what=${1:-all}
case $what in all | api | browser) ;; *) stop "Use ./test.sh, ./test.sh api or ./test.sh browser" ;; esac

# --- Is everything ready?
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  . "$HOME/.nvm/nvm.sh" --no-use
  nvm use >/dev/null || stop "Node $(cat .nvmrc) is not installed. Run: nvm install"
fi
node -e 'const [a, b] = process.versions.node.split("."); process.exit(a > 22 || (a == 22 && b >= 12) ? 0 : 1)' ||
  stop "Node 22.12 or newer is needed. See \"Node version\" in README.md"

for part in backend frontend; do
  (cd $part && npm ls >/dev/null 2>&1) ||
    stop "The packages in $part are out of date. Stop the servers, then run: (cd $part && npm ci)"
done

(cd backend && node -e '
  const env = { ...require("dotenv").config({ processEnv: {}, quiet: true }).parsed, ...process.env };
  const { Client } = require("pg");
  const db = new Client({ host: env.DB_HOST || "127.0.0.1", port: env.DB_PORT || 5432, user: env.DB_USER, password: env.DB_PASSWORD, database: "postgres" });
  db.connect()
    .then(() => db.query("SELECT current_user AS name, rolcreatedb OR rolsuper AS ok FROM pg_roles WHERE rolname = current_user"))
    .then(({ rows: [user] }) => {
      if (!user.ok) console.log(`Once only, let the tests make their own databases. Run:\n   psql postgres -c "ALTER USER ${user.name} CREATEDB"`);
      process.exit(user.ok ? 0 : 1);
    })
    .catch((err) => (console.log(`Postgres is not answering (${err.message || err.code}). Is it running?`), process.exit(1)));
') || stop "The database is not ready, see above"

# --- The tests
run() {
  printf '\n▶ %s\n' "$1"
  (cd "$2" && shift 2 && "$@") || stop "FAILED: $1. Do not merge yet; the reason is above."
}

run "Type check, backend" backend npm run --silent typecheck
run "Type check, frontend" frontend npm run --silent typecheck
if [ "$what" != browser ]; then
  run "API tests" backend npm test --silent
fi
if [ "$what" != api ]; then
  run "Test browsers (downloaded the first time)" frontend npx playwright install chromium webkit
  run "Browser tests" frontend npm test --silent
fi

if [ "$what" = all ]; then
  printf '\n✅ Everything passed. Safe to merge.\n\n'
else
  printf '\n✅ The %s tests passed. Run ./test.sh for all of them before merging.\n\n' "$what"
fi
