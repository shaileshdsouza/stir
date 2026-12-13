# Stir

Stir is a hands-free cooking prototype. Bring a supported recipe or YouTube link, check the ingredients, then follow one cooking step at a time. The recipe, timer and creator source are available even with voice off.

## Try Stir\n\n[Teach a recipe by voice](https://stir-next-pwa-d1211.sd-labs.workers.dev/teach) · [DOSA-03 walkthrough and source](stir-next/teach/)\n\nFor the new author and learner demo, open the link above or choose **Teach a recipe** on the Stir Next home screen. The Docker preview is at /stir/teach.

[Open the live cooking guide](https://stir-next-pwa-d1211.sd-labs.workers.dev/?voice=live&build=32) for voice, recipe search and guided cooking. Choose Shakshuka, check the ingredients and tap Start cooking. Tap the oil on the onion step to see the amount and picture. Use Talk to Stir to ask a question. Microphone access is optional. Live voice uses Gemini, sends audio and recipe context to the service, and depends on available quota.

The [new client and tests](stir-next/) also include a keyless preview. After starting Docker, open [the new guide](http://localhost:3000/stir/) or choose **Test tools → Try the new Stir cooking guide**. It supports the sample recipe, pasted instructions, timers, typed controls and simulated voice requests. The preview leaves the microphone off.

## Run the judge build (Docker)

No API key, `.env`, account or npm install is required.

```sh
docker compose up --build
```

Open **http://localhost:3000/**. To stop, use Ctrl+C, or run `docker compose down` in another terminal.

The judge build starts with the link field. Choose an example card, or paste a link yourself. **Test tools → Open prepared Shakshuka test** is a built-in fallback if a hosting network blocks public recipe sites. In an imported guide, choose **Start guided cook**, review ingredients, then **Start cooking**. Voice is always optional.

### Known-good sources

- [Natasha’s Kitchen Shakshuka video](https://www.youtube.com/watch?v=QOUd3lvuhMM) opens a publisher-linked 12-ingredient, five-step guide without a separate written URL.
- [Natasha’s Kitchen guacamole](https://natashaskitchen.com/best-guacamole-recipe/) opens a written-website guide. Ingredient photos are credited when available.
- Videos without usable ingredients and steps can open a preview instead of a guessed recipe. Without Gemini, browser speech (if available), text commands and controls are available. Source playability, chapter coverage, captions and browser speech depend on browser/publisher access.

## Optional local developer mode

Node.js 24 can run the app without Docker: `node server.mjs`, then open http://localhost:3000/. Run `node --test tests/*.test.mjs` to check logic and connection behavior. Chrome smoke scripts use an isolated profile, public recipe metadata or mocks as documented.

Optional Gemini credentials are **server-side only**. See `.env.example` for names and placeholders. The Mac Gemini launcher asks for a known Free-project key in a hidden prompt. Do not commit a populated `.env`, API key, or private turn/usage export. The public-preview configuration leaves paid and Gemini calling disabled.

See [JUDGE-PREVIEW.md](JUDGE-PREVIEW.md) for optional HTTPS deployment and [VIDEO-GUIDE.md](VIDEO-GUIDE.md) for source, language and test boundaries.

## Optional Cloudflare hosting

Cloudflare is not needed for the judge build. For this Node/Docker server, the closest Cloudflare option is [Containers](https://developers.cloudflare.com/containers/get-started/): it uses your Dockerfile and a Worker to route requests. Deployment needs [Wrangler](https://developers.cloudflare.com/workers/wrangler/), a running Docker engine, and the [Workers Paid plan](https://developers.cloudflare.com/containers/platform/pricing/). Cloudflare Pages is not a drop-in host for this server.

Keep a public preview keyless: set `STIR_PUBLIC_ORIGIN` to the deployed HTTPS origin. This release disables Gemini in public-preview mode. A future protected deployment that enables Gemini must store keys as [Cloudflare secrets](https://developers.cloudflare.com/workers/configuration/secrets/) and pass them only to the server runtime, never to browser settings or GitHub. No Cloudflare deployment or billing is configured by this repo.

### Optional keyless Worker demo

The separate Worker entry point in `wrangler.jsonc` is an intentionally limited,
keyless demo. It offers two credited fallback examples (Shakshuka and guacamole), plus bounded public imports from Natasha’s Kitchen, RecipeTin Eats, Sally’s Baking, Love & Lemons, and Budget Bytes. Paste a single YouTube video link: Stir looks for a creator-provided recipe or steps and shows a video-only preview if it cannot verify those. The Worker does not fetch arbitrary recipe hosts or invent steps. Imports work without Gemini or other paid calls.
The repository's Docker/Node entry point above remains the complete judge build.

For managed builds, connect only this repository in Cloudflare Workers Builds.
Select `main` for production, disable branch previews, use
`node --test tests/*.test.mjs` as the build command, and
`npx --yes wrangler@4.106.0 deploy` as the deploy command. No Gemini secrets
or user-supplied keys should be added to this preview.

### Optional, limited Gemini Live in the hosted demo

The hosted preview defaults to keyless. To enable its optional voice feature,
configure the `STIR_HOSTED_GEMINI_FREE_API_KEY` **Secret** on the
`stir-judge-preview` Worker, using a dedicated Gemini project explicitly
verified as Free and without billing. Do not put it in Git, a plain variable,
or client code. Clear that secret to disable hosted voice.

The site discloses that audio goes directly to Google before requesting the
microphone. The preview grants up to five starts per browser, with free voice up to
three minutes per start. The demo still allows six successful starts per network,
twelve across the preview, and two concurrent voice connections. The Worker
stores a keyed network digest, not raw IPs, and uses a SQLite Durable Object
for atomic allocation. The browser receives only a single-use, short-lived
Google credential with a fixed cooking-only session configuration. If Google
does not issue a credential, the visitor's browser allowance is not spent,
but the attempt still counts against the global abuse guard. If a credential
was issued, a subsequent disconnect may still count. Guided Cook and typing
remain usable without Gemini. Prompt restrictions reduce off-topic use, but
cannot prevent Google receiving off-topic audio before the model interprets it.

### Paid voice backup is off by default

If the Free project returns a confirmed Google quota error, the hosted guide
can offer a separately opted-in paid Gemini voice session. The same cooking
step and local timers stay running. A generic outage does not trigger the offer.
The default is to ask before using backup. If the operator also sets
`STIR_HOSTED_PAID_BACKUP_AUTO=1`, the initial voice consent discloses the
backup and the backend may make exactly one backup attempt on confirmed quota.
The demo can allocate at most three paid starts (including rejected attempts),
up to ten minutes of elapsed time per paid credential; these are not limits on
cook length. There is no automatic reconnect. Google may reject earlier or
complete in-flight output after the deadline; spend enforcement is separate.
The Google project’s own spend cap is separate; it may not stop in-flight usage.

To activate only after confirming the dedicated Google project’s billing and
spending controls, set `STIR_HOSTED_GEMINI_PAID_BACKUP_API_KEY` as an
encrypted runtime Secret and set `STIR_HOSTED_PAID_BACKUP_ENABLED` to `1`.
The verified Free key stays in its existing secret. No paid credentials are
needed for either the hosted Guide or the keyless Docker evaluation path.
