# EasyQA for the web, 0.1.0, the build without screens

This is `dist/core.mjs` of the package `@easyqa/web` from https://easyqa.io (MIT, see LICENSE), only without its last line, which names a source map.
It takes the picture and the facts, and sends them when the player presses Send. The form itself is ours: `game/src/feedback.ts`.
To replace it, download the newer EasyQA-Web zip and copy `core.mjs`, `core.d.ts` (here `core.d.mts`), `types.d.ts` and `LICENSE` over these files. The tests then say whether it still fits: `npm test`.
