# Stir · Round 2 Video Guide

From **Round 2 Video Guide**, run **Start Stir Round 2.command** (local **3072**, no key). Paste a YouTube URL into **Bring a recipe link**, then choose **Preview source**. If Stir verifies a complete recipe, step one and the ingredient list appear immediately, with **Start guided cook** for browser voice. **Start Round 2 with Gemini.command** uses port **3073** with an existing Free key for the reviewed Shakshuka path; imported cooks use browser speech or local controls.

Stir follows up to three explicitly recipe-labelled links from the publisher’s public description. It accepts a linked written page only when its structured Recipe embeds the exact same YouTube video. It also accepts a complete ingredient list and ordered instructions published directly in the video description. Timers require an explicitly published duration; it does not assume that an edit or chapter duration is cooking time. Publisher chapter segments and reusable ingredient photos are displayed where supported; clip boundaries are metadata, not independently reviewed footage.

Example: paste [Natasha’s Kitchen video](https://www.youtube.com/watch?v=QOUd3lvuhMM) only. No written link is needed from the user. Stir automatically opens the matching 12-ingredient, 5-step cook and exposes nine publisher chapters.

A blocked or incomplete video stays a preview. This does not extract a recipe from spoken captions or raw footage, and it does not infer missing amounts or steps. No publishing, no Paid voice, and no modification to the prior pilot or test exports.

## Optional video-analysis fallback (3073)

When the public source is complete enough to preview but does not publish a recipe, the Gemini launcher offers **Analyze video with Gemini** for public videos of 30 seconds to 15 minutes. Use it only with your confirmed Free project key. It runs only on a user click, sends only the public URL to Google with an extraction prompt, and limits the local session to three explicit attempts. Review the ingredient amounts and summarized steps before starting; any inferred clip cue is marked estimated and never drives a timer. No fallback to Paid. This path has mocked coverage but was not run with a real key. [Google’s public-YouTube input documentation](https://aistudio.google.com/docs/video-understanding#youtube).


## Source video and conversation in Guided Cook

The active step has its own source panel. When a single published chapter matches the step title or same action/ingredient, choose **Play step chapter**. Video-derived candidate clips are tagged **Suggested** and should be checked. The original Preppy Kitchen Shakshuka video has no published chapter bounds, so the prepared cook offers the full original video and a technique card without calling either a matching clip. Playback is user-initiated and requested muted. An off-recipe suggestion pauses the same player without moving the cook or timer; **Resume video** is explicit. Playing a clip in a dry run does not establish its exact frame coverage.

**Auto · follow conversation** is the default. Gemini Live accepts raw mic audio and is asked to follow each utterance, including the first one. English (India), Hindi, or Kannada can also be selected explicitly. Browser recognition still uses one selected/browser locale. The Gemini launcher optionally offers Live on an imported recipe after it opens; guided step actions and timers stay local. Real multilingual and imported Live voice still require a mic test. In video analysis, the model receives the public video and is instructed to preserve quantities while translating source speech; a Hindi or Korean result has not been verified in a real provider test.

## Simpler start and timer cues

The start screen leads with one recipe-or-video link field. Shakshuka is optional, and voice/recording settings stay tucked away until opened. Both the sample and imports show countdowns from the actual timer deadline in `MM:SS`. While a timer is running, ask “How much time is left?” Dry runs are clearly labeled and never change an already-started timer.

The old generic synthesized timer announcement is replaced by a local two-note chime unless a prepared voice pack is available. To prepare the three short Google voices, run **Prepare Google Timer Voices.command** in this folder and use a confirmed Gemini Free project. It sends only fixed expiry phrases to [Gemini 3.8 Flash-Lite TTS](https://aistudio.google.com/docs/pricing#gemini-3.8-flash-lite-tts), stops if Google rejects a request, and never falls back to a paid route. Listen to any generated clips before recording the demo. No Google voice clips have been generated or auditioned here; the chime and named visual check are the ready fallback. Playing a prepared clip uses no provider call. The timer's name, exact time, and what to check remain visible either way.

## Entry hierarchy for the demo

The dedicated entry screen presents one action: paste a cooking video or recipe URL and open it. Optional examples sit below it, with the original site/channel links retained. This follows [Elicit’s central entry and subordinate examples](https://mobbin.com/screens/9e04551b-0577-4bb1-a8c0-8e6fa15a3db0) and [TinyPNG’s input-as-the-tool](https://tinypng.com/) pattern, rather than a YouTube-style feed. Neither example is presented as a creator partnership or a popularity claim. Voice appears when a recipe is open; timer details are for a cook, not browsing. Test tools in the upper corner opens the opt-in recorder and diagnostics on demand.
