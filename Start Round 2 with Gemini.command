#!/bin/zsh -f
set -eu
cd -- "${0:A:h}"
if /usr/sbin/lsof -nP -iTCP:3073 -sTCP:LISTEN >/dev/null 2>&1; then
 print -u2 'Port 3073 is in use. The Video Guide build already has a server on this port. The original cook does not need to be closed.'
 exit 1
fi
unset GEMINI_API_KEY GEMINI_FREE_API_KEY GEMINI_PAID_API_KEY
print 'Enter keys locally. Nothing you paste here is displayed or saved to a file.'
IFS= read -r -s 'GEMINI_FREE_API_KEY?Free project API key: ' || exit 1
print
setopt extended_glob
GEMINI_FREE_API_KEY=${GEMINI_FREE_API_KEY##[[:space:]]#}
GEMINI_FREE_API_KEY=${GEMINI_FREE_API_KEY%%[[:space:]]#}
if [[ -z "$GEMINI_FREE_API_KEY" || "$GEMINI_FREE_API_KEY" == *[[:space:][:cntrl:]]* ]]; then
 print -u2 'A free-project key is required. Paste only the key, without labels or spaces. Nothing was sent.'
 exit 1
fi
(
 for i in {1..32}; do
   if /usr/bin/curl --noproxy '*' -fsS http://127.0.0.1:3073/api/status 2>/dev/null | /usr/bin/grep -q '"gemini":true'; then
     /usr/bin/open -a '/Applications/Google Chrome.app' http://127.0.0.1:3073/
     exit
   fi
   /bin/sleep .25
 done
) &
print 'The prepared guide is the default. Gemini Free is optional. Paid voice is disabled.'
print 'Control-C stops Round 2 and removes the keys from this process.'
export GEMINI_FREE_API_KEY
export BIND_HOST=127.0.0.1 PORT=3073 STIR_ENABLE_VIDEO_ANALYSIS=1 GEMINI_LIVE_MODEL=gemini-3.8-live GEMINI_LIVE_API_VERSION=v1beta
exec /usr/local/bin/node ./server.mjs
