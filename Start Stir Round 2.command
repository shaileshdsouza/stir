#!/bin/zsh -f
set -eu
cd -- "${0:A:h}"
unset GEMINI_API_KEY GEMINI_FREE_API_KEY GEMINI_PAID_API_KEY
export BIND_HOST=127.0.0.1 PORT=3072
echo 'Leave this window open while testing. Control-C stops Round 2 only.'
if /usr/sbin/lsof -nP -iTCP:3072 -sTCP:LISTEN >/dev/null 2>&1; then
  echo 'Port 3072 is already in use. If Round 2 is already running, open http://127.0.0.1:3072/.'
  exit 1
fi
(
  for i in {1..30}; do
    if /usr/bin/curl --noproxy '*' -fsS -o /dev/null http://127.0.0.1:3072/ 2>/dev/null; then
      /usr/bin/open -a '/Applications/Google Chrome.app' http://127.0.0.1:3072/
      exit
    fi
    /bin/sleep .25
  done
) &
exec /usr/local/bin/node ./server.mjs
