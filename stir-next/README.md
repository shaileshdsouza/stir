# Stir Next · Build 32

[Open the hosted guide](https://stir-next-pwa-d1211.sd-labs.workers.dev/?voice=live&build=32) for live voice, search and imports. To try it locally, run `docker compose up --build` from the repository root and open [the keyless demo](http://localhost:3000/stir/). You can also run `node server.mjs` from the root. The local preview simulates selected voice commands.

## Ingredient pictures

Nine illustrations share one WebP sheet. Each square is 418 pixels across. The largest picture in the viewer is 346 CSS pixels wide. The heading carries the recipe amount, and Other names expands the aliases. The image is for identification only. For ingredients fetched separately, the viewer caps the display size at the original image width.

## Mobile cooking

Try Shakshuka and tap Start cooking. The top line shows the recipe title and step count. Open the three-dot menu to repeat a step, check servings, set a custom timer, change the theme or text size, pause, or end the session. The bottom bar keeps Talk to Stir, the keyboard and Next together. The back arrow appears from the second step onward. Tap the keyboard to ask a question and the close icon to dismiss a response.

On the onion step, try “How much olive oil?” to see the ingredient. Use Ingredients to open the full list and Current step to return. Tap the timer and then Next. Keep cooking preserves the deadline. Leave Stir visible for timer sounds.

## Interaction feedback

Hover over a recipe, the search button, an ingredient thumbnail or a control in either theme. Keyboard focus remains visible. Touch controls respond to a press. An unchecked ingredient stays empty until confirmed. Check marks, step progress, timer updates and the finish illustration respond to changes in the recipe. The operating system’s reduced motion setting disables movement. Cooking actions never wait for an animation.

On the hosted client the six bars reflect the voice phase. The app uses the level of accepted microphone frames and the audio already scheduled for a reply. It opens no extra microphone connection. The animation falls back to a phase indicator when levels are unavailable. Quiet mode still listens for a resume request. Mute stops capture.

The offline HTML has a separate voice demo. Tap Talk to Stir and choose a sample phrase. A short simulation runs the selected action in the current local recipe. It never opens the microphone. Where an English voice is available locally, you can turn on read-aloud. Stop the demo to cancel a pending action. A step change that already happened stays in place.

To rebuild the companion from this directory, install Python 3 and esbuild 0.28.2, then run the command below. ESBUILD_BINARY_PATH can point to a local esbuild executable.

    python3 build-preview.py Stir-32-Preview.html

## Verification

Use Node 24 on Linux from this directory.

    npm ci --ignore-scripts --no-audit --no-fund
    npm test

Build 32 passed 122 unit checks and 14 browser suites. These use simulated voice and network responses. The optional STIR_TEST_SHOTS environment variable selects an existing output folder for screenshots.

## Files

This directory includes the hosted client, local demo, assets, tests and an updater for the existing Worker. Online voice, search, recipe import and dynamic images need the hosted services. The standalone HTML companion supports a subset for local interaction. No private credentials or user logs are included.

To reconstruct the preview Worker from the original raw Build 28 JavaScript module without multipart headers, run the following commands.

    node worker-update.mjs /path/to/build28.mjs /path/to/build32.mjs
    node --check /path/to/build32.mjs

The updater checks the baseline and changed client hashes against build.json. It writes a separate file and does not deploy. The final Worker hash is checked when present in the manifest.
