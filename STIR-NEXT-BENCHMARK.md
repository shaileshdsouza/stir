# Stir Next voice benchmark

Run the same sequence once in Gemini Live mode and once in on-device mode, with the same Shakshuka recipe, browser, and input phrases. Use the separate staging project rather than a judge key. Capture the project usage before and after; isolate runs enough that late-arriving usage can be assigned to the right run. The initial AI Studio screenshot was before Stir Next testing, not a measured control run. The preview is limited to three-minute Live grants; pause between scripted runs, and don't treat grant expiry as a failed recognition.

| Prompt or action | Result to verify |
| --- | --- |
| Start guided cook, then “next step” and “repeat” | The hybrid plays prepared narration and changes only the requested step; no Gemini call for either command |
| Wait for an actual timer offer, then “yes” | Start exactly one local timer; a “yes” without an offer never starts it |
| “Do the eggs go in next?” | No step change; a question remains a question |
| “I think I'm done here” | Clarify before moving; measure the optional Decision check separately |
| Confirm “use fresh tomatoes instead of canned,” then ask about that substitution | Live Q&A has the current step, confirmed substitution, and active timer; no unrelated transcript |
| Try a supported Hindi or Kannada command, then switch languages | Record recognition result/selected language pack; distinguish a missing pack from a wrong command |

Record metrics for the whole run: session starts, Decision requests, spoken-audio seconds transmitted, provider input/output tokens by modality, time from end of speech to first useful sound, and wrong step/timer changes. Use Stir's usage export and the staging project's [AI Studio Usage](https://aistudio.google.com/usage) rather than Cloudflare web traffic. Provider snapshots may be cumulative; do not sum repeated snapshots. The free project does not supply a paid bill to compare: report observed usage separately from paid-equivalent pricing. Confirm real browser language coverage and interruption behavior separately; simulated transcripts cannot prove either.

## First transport check (Dec 1, 2026 IST)

Two capped Free provider sessions on staging, using synthetic English input. The baseline sent two common commands and the cooking question as audio. The hybrid handled those commands outside the model and sent only the question as text. This used direct provider transport, not a real user microphone.

| Metric | Baseline | Hybrid |
| --- | ---: | ---: |
| PCM audio uploaded | 7.26 s | 0 s |
| Gemini turns | 3 | 1 |
| Question send/end-of-audio signal to first reply audio (excludes connection, STT, and consent) | 845 ms | 482 ms |
| Connection ready time (including token) | 3,881 ms | 2,073 ms |
| Last provider total-token snapshot (not billed usage) | 2,122 | 1,751 |

The provider's hybrid snapshot still reports audio-category context. Zero audio **uploaded by Stir** is not zero provider audio tokens. Do not sum snapshots, extrapolate cost per cook, or infer that the hybrid is faster end to end from this sample. A paired real-browser cook with isolated project usage still needs to be run.
