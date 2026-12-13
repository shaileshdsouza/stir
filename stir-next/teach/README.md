# Stir Next · Teach a recipe · DOSA-03

[Open Teach a recipe](https://stir-next-pwa-d1211.sd-labs.workers.dev/teach) · [Open Cook Mode](https://stir-next-pwa-d1211.sd-labs.workers.dev/)

Choose **Teach a recipe** on the Stir Next home screen. The author can speak, type, attach one optional photo or video and review the written recipe in English, Kannada, Hindi or Telugu. Continue by voice is opt-in. File selection needs a tap.

## Quick walkthrough

1. Choose **Try Meera’s dosa**, answer the pan question and **Approve recipe**. The sample fixes quantities, timing and three steps. Meera is a demo author.
2. **Start cooking**. Switch the learner language if desired. Ask the offered question about tearing batter. A timer can keep running.
3. Review **Share question with author**, optionally choose **Still stuck**, then **Confirm share**.
4. Switch to **Author**. Open **Original exchange** for the exact question and response. Choose **Correct**, dictate a reply or use the example. Preview and **Approve as step tip**.
5. **Try as learner** and ask the same question. The correction appears for this step and issue. Other questions get separate answers. **Remove tip** leaves the original recipe and exchange intact.

This demo simulates two roles in one browser profile. Only confirmed exchanges enter the author's history. Data and attached files remain on the device. When Gemini is enabled, spoken turns, text, translations and relevant cooking context are processed by Gemini. The dedicated original recording option remains local. Browser dictation in sample mode may use the browser's recognition service. The preview does not publish recipes or sync between people.

## Run and check

Open **Stir-DOSA-03.html** directly for the keyless version or visit **/stir/teach** on the Docker server. In this directory, Node 20+ can run `node start.mjs --gemini` with the existing `GEMINI_FREE_API_KEY` environment variable. Otherwise the launcher uses samples. The PWA uses the existing server binding and a separate quota for teaching.

Run `node --test test.mjs`. The Chromium checks in `check.py` and `coverage.py` use Python Playwright, FFmpeg and the CHROMIUM environment variable. The latter uses simulated speech and a mocked Gemini transport. Run `python3 build.py` with esbuild on PATH to rebuild the page. The hosted route is in `route.mjs`. It uses an isolated /api/teach endpoint. No keys are stored in the client.

