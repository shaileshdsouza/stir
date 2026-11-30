# Stir · judge-preview candidate (not deployed)

Use the **Round 2 Video Guide** folder as the deployment source. It is a Node.js 24 app with a Dockerfile and no required npm install. Start with `node server.mjs` locally, or bring the folder into a Node host that supports a listening server.

## Public mode

Set `STIR_PUBLIC_ORIGIN` to the exact HTTPS origin the judges will open, e.g. `https://stir.example.com`, `BIND_HOST=0.0.0.0`, and the platform’s `PORT`. Do not provide API credentials. When a public origin is configured, the server disables Gemini even if a key is accidentally in the environment. Public import requires exact same-origin browser requests; source fetching is restricted to public HTTPS, checks targets on redirects, and limits redirects, response size, and time. A locked-down egress network is recommended in production. Rate limits are intentionally conservative for a small judging group.

## Show these in the demo first

1. Paste https://www.youtube.com/watch?v=QOUd3lvuhMM by itself. This public source supplies a matching publisher recipe with 12 ingredients and 5 steps. The app links back to the creator and uses chapter metadata where it can align a step.
2. Paste https://natashaskitchen.com/best-guacamole-recipe/. A written recipe imports with seven ingredients and three steps; attributed photos appear after lookup where available.
3. Use **Test tools → Open prepared Shakshuka test** for a fully local sample timer. The prepared original has no matched clip boundaries, so it does not pretend the whole original is a step clip.

No-key deployment is not the same as a real Gemini mic demo. Record testing of optional Gemini Live or model-derived footage separately on your own local Free project if and only if that run succeeds. Keep API keys, exported turn history/usage, and local review artifacts out of public files. Test both public examples on the final host before sharing it. The project, hosted preview, GitHub repo, and demo video have not been published by this work.
