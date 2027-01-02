# Sail the Stars

The main menu offers Explore, Mission and Practice. Mission is Find Home, the game this started as; Practice is the same search with labels.

## Goal of Explore mode

A digital replica of the universe, free in the browser: real data where it exists, procedural detail where it doesn't, and the made-up parts labelled. It includes the best-known celestial objects and looks as photorealistic as possible within 30 fps at 1080p on integrated graphics and two download limits:

- **First visit: 4 MB.** Everything the browser downloads before the main menu is usable.
- **Save offline: 20 MB.** Everything listed in `offline-files.json`, added up in its `bytes`.

Data that only matters near one body loads on approach: maps through `js/map-slots.js`, Earth's clouds, storms and city lights through `loadForApproached` in `js/main.js`. Until it arrives the body shows a plain look, and `js/fade-ins.js` fades the picture in.

## Before opening a PR that touches shaders

A fragment shader may use at most 224 uniform vectors, the least WebGL2 guarantees. Some phones stop at 256 and refuse to load the app past that, while PCs often allow 1,024, so a shader that is over the limit still works on a PC. This has broken phones more than once.

Run the check in the browser console on the app's page, served locally:

```js
await import('/apps/sail-the-stars/tools/check-shader-limits.js')
```

No row may say `TOO MANY` or `did not link`. A `float` costs as much as a `vec4`, and arrays cost one vector per entry. Per-body data that doesn't fit goes in the `BodySurroundings` uniform block, which doesn't count.

The check covers `js/shaders.js`, not the shaders kept in other modules.
