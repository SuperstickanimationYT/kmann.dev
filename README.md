# kmann.dev

Games, simulations and other small programs, all reachable from one domain.
Made by kmann314 ([kmann-314](https://github.com/kmann-314) on GitHub, SuperstickanimationYT until January 2027).
Play them at [kmann-dev.vercel.app](https://kmann-dev.vercel.app).

The code is public to read, but it has no open source license. See [LICENSE](LICENSE), and
[credits.html](credits.html) for the parts that belong to others. Add a credit there whenever an app
starts using something made by someone else.

The site itself is static files with no build step and no dependencies, with one exception:
the Astrophoto Editor vendors [jxl-oxide-wasm](https://www.npmjs.com/package/jxl-oxide-wasm) 0.12.6 in
`apps/astro-edit/vendor/` to read the JPEG XL inside Samsung Expert RAW DNGs at 16 bits.

## Layout

```
index.html                 project index
about.html                 about page
contact.html               contact page
credits.html               who made what, and what belongs to others
LICENSE                    what people may do with the code
saves.html                 downloads every app's saves as one file, and restores them
vercel.json                trailing slashes, and the proxy for apps hosted elsewhere
assets/css/site.css        shared shell (colour tokens, header, footer)
assets/css/home.css        project card grid
assets/css/app.css         app page chrome
assets/css/studio.css      full-screen canvas with an overlay settings panel
assets/js/studio.js        collapsible side panel on desktop, draggable bottom sheet on phones
assets/js/offline.js       the per-app "Save offline" / "Install app" button
assets/js/saved-apps.js    which storage keys belong to which app
assets/js/saves-notice.js  the one-time warning that saves live only in this browser
sw.js                      serves a saved app from cache when the network is gone
tools/offline-files.mjs    writes each app's manifest.webmanifest and offline-files.json
assets/js/projects.js      the project list
assets/js/render-projects.js
apps/<slug>/               one folder per app that lives in this repo
apps/template/             starting point to copy for a new app
```

Each app owns its folder and imports nothing from its siblings, so any one of them
can be lifted out later without untangling the rest.

## Adding an app that lives here

1. `cp -r apps/template apps/<slug>` and edit `apps/<slug>/index.html` and `app.js`.
2. Drop a 4:3 screenshot at `assets/img/posters/<slug>.webp`.
3. Add an entry to `PROJECTS` in `assets/js/projects.js`:

   ```js
   {
     title: 'Wave Tank',
     href: 'apps/wave-tank/',
     category: 'simulations',
     tags: ['Simulation', 'Vibecoded'],
     poster: 'assets/img/posters/wave-tank.webp',
     blurb: 'One line, shown on hover.',
     status: 'live',
   }
   ```

`category` is the `id` of one of the `CATEGORIES` at the top of the same file; the home
page groups cards under those headings. `tags` show on the card, any mix of Game, Simulation,
Generator, Tool, Vibecoded and Manually coded. The search bar matches titles, blurbs and tags.

`status: 'planned'` renders a dashed placeholder card and ignores `href`.

`status: 'wip'` moves the card out of its category into the collapsed Prototypes shelf at the
bottom of the home page. Also add
`<span class="wip-tag" title="This app is unfinished. Expect bugs and missing parts.">Work in progress</span>`
right after the app's title in its header, and remove both when the app is done.

Apps built around a canvas and a settings panel use the studio layout instead of
`app.css`: link `studio.css`, give `<body>` the `studio` class, put the canvas in
`<main class="studio-stage">` and the controls in an `<aside class="studio-panel"
data-studio-panel>` holding a `data-studio-handle` button and a `.studio-panel-body`,
then load `studio.js` as a module. The Galaxy Photo Generator is the reference.

The studio panel suits one set of settings for the whole canvas. Apps where you
edit many separate things, such as bodies, parts or nodes, open a menu for the thing
you click instead, holding only what edits it. Put adding behind a + button and
other tools behind their own menus, so nobody scrolls one long panel to find a
field. System Builder is the reference.

## Saves

Apps keep saves in the browser's `localStorage`, which is tied to the site's address. `saves.html` backs up
and restores everything in it, so an app needs no backup of its own. An app that saves needs:

- storage keys that start with its own name
- an entry in `assets/js/saved-apps.js`, where `progress` matches the keys people would miss, not settings
- `<script type="module" src="../../assets/js/saves-notice.js"></script>` in its page, and both files in its
  `offline-files.json`

Keep saves in `localStorage`. The backup doesn't read IndexedDB.

## Offline copies

Every app has a "Save offline" button. It downloads the files listed in the app's
`offline-files.json` into the browser's cache and registers `sw.js` for that app's
folder. From then on the app loads from the network when it can and from the saved
copy when it can't, and each online visit refreshes the copy. Browsers that support it
then offer "Install app", which opens the app in its own window.

The list is generated from `git ls-files`, so after adding, renaming or deleting files
in an app, commit them and run:

```
node tools/offline-files.mjs
```

A stale list only matters for files a visitor never loaded while online.

## Adding an app that lives in another repo

An app with its own repo and its own deploy stays there and gets proxied, so
kmann.dev never holds a copy and never falls behind. FractalExplorer works this
way: it is developed in [kmann-314/fractal-explorer](https://github.com/kmann-314/fractal-explorer)
and deployed on its own Vercel project, and `vercel.json` here rewrites
`/apps/fractal-explorer/*` onto that deployment. Merging there is live here.
Block Text works the same way, from [kmann-314/blocktext](https://github.com/kmann-314/blocktext).

To add another, copy the blocks in `vercel.json`:

- a **rewrite** pair forwarding `/apps/<slug>/*` to the upstream deployment, one
  entry preserving a trailing slash for directories and one without it for files
- if the upstream serves its page at `/`, a **rewrite** from `/apps/<slug>/` to
  the upstream's `/`, as Block Text has
- if the upstream redirects `/` instead, a **redirect** sending bare `/apps/<slug>`
  to whatever the upstream serves as its entry point, so that redirect never fires

That redirect matters. FractalExplorer answers `/` with a 307 to an absolute URL on its
own domain, which would bounce visitors off kmann.dev. Sending them straight to
the real entry point avoids it.

Use the project's production domain (Settings → Domains on Vercel). Per-deployment
URLs sit behind Vercel's sign-in.

The upstream must use relative paths throughout, or it will break under a subpath.

## Local preview

```bash
python -m http.server 8000
```

Proxied apps 404 locally, because the rewrites only exist on Vercel. Use a Vercel
preview deployment to check those.
