# Stir

Stir is a hands-free cooking prototype. Bring a supported recipe or YouTube link, check the ingredients, then follow one cooking step at a time. The recipe, timer and creator source are available even with voice off.

## Run the judge build (Docker)

No API key, `.env`, account or npm install is required.

```sh
docker compose up --build
```

Open **http://localhost:3000/**. To stop, use Ctrl+C, or run `docker compose down` in another terminal.

The judge build starts with the link field. Use **Try this video** or **Try this recipe** under the two examples, or paste a link yourself. **Test tools → Open prepared Shakshuka test** is a built-in fallback if a hosting network blocks public recipe sites. In an imported guide, choose **Start guided cook**, review ingredients, then **Start cooking**. Voice is always optional.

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
keyless demo. It offers two credited, curated examples (Shakshuka and
guacamole), with no Gemini requests and no arbitrary-link network fetches.
The repository's Docker/Node entry point above remains the complete judge build.

For managed builds, connect only this repository in Cloudflare Workers Builds.
Select `main` for production, disable branch previews, use
`node --test tests/*.test.mjs` as the build command, and
`npx --yes wrangler@4.106.0 deploy` as the deploy command. No Gemini secrets
or user-supplied keys should be added to this preview.
