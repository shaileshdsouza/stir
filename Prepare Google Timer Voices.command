#!/bin/zsh -f
set -eu
cd -- "${0:A:h}"
unset STIR_CONFIRMED_FREE_KEY STIR_TTS_USER_CONFIRMED
print 'Prepare up to three short local timer clips using Google Gemini 3.8 Flash-Lite TTS.'
print 'Use ONLY an API key from a Gemini Free project; Stir cannot verify the project’s billing tier.'
print 'This sends only fixed alert phrases, not the recipe, microphone, or turn history.'
IFS= read -r 'confirm?Type FREE to continue, or press Return to stop: ' || exit 1
[[ "$confirm" == FREE ]] || exit 0
IFS= read -r -s 'STIR_CONFIRMED_FREE_KEY?Free project API key: ' || exit 1
print
[[ -n "$STIR_CONFIRMED_FREE_KEY" ]] || exit 1
export STIR_CONFIRMED_FREE_KEY STIR_TTS_USER_CONFIRMED=1
exec /usr/local/bin/node ./prepare-timer-voices.mjs
