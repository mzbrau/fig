# CodeTour · Set up the hosted viewer

> Run this when `.codetour/viewer.json` has `setup: "pending"`, or when the user asks to set up the hosted viewer.

---

## Goal

Publish the CodeTour viewer as part of a static site. The site build copies the graph and layout into the output. Source code is read from GitHub when someone opens it.

## Step 1: Make sure a graph exists

If neither `.codetour/features.json` nor `.codetour/monorepo.json` exists, run `.codetour/prompts/scan.md` first.

## Step 2: Find the documentation platform

```bash
node .codetour/scripts/setup-viewer.mjs detect
```

Check the result yourself. A `config.yaml` or `conf.py` is not always a docs site. Tell the user what you found. If there are several docs sites, ask which one to use.

## Step 3: Connect the viewer

### Docusaurus

```bash
node .codetour/scripts/setup-viewer.mjs docusaurus <site dir>
```

This adds `src/pages/codetour.jsx` and runs the viewer build before `start` and `build`.

1. Add `{ to: '/codetour', label: 'CodeTour', position: 'left' }` to `themeConfig.navbar.items` in `docusaurus.config.*`.
2. If the site uses pnpm or Yarn 2+, check that `prestart` and `prebuild` run. If they do not, prefix the `start` and `build` scripts with the same command and remove the `pre*` entries.
3. Run `npm run build` in the site folder and fix any failure.

### Another platform

1. Choose an output folder inside the platform's static files, for example `docs/public/codetour-viewer` for VitePress or `docs/codetour-viewer` for MkDocs.
2. Record it: `node .codetour/scripts/setup-viewer.mjs custom <out dir> <platform>`.
3. Run `node .codetour/scripts/build-site.mjs` before the platform's own build, in its scripts and in its deploy workflow.
4. Add a CodeTour page that embeds the viewer. Start from `.codetour/templates/embed.html` and use the public path of the output folder, including any base path. Keep `data-codetour` on the iframe and load `codetour-embed.js` on the page.
5. Link the page from the site navigation.
6. Build the site and confirm the page and `codetour-site.json` are in the output.

### No documentation platform

```bash
node .codetour/scripts/setup-viewer.mjs pages
```

This writes `.github/workflows/codetour-pages.yml`. Tell the user to set **Settings > Pages > Source** to **GitHub Actions**.

## Step 4: Check the GitHub source

- `github.owner` and `github.repo` in `.codetour/viewer.json` must name the repository that holds this code.
- For a private or internal repository, visitors enter a read-only GitHub token to see code. The graph itself is visible to anyone who can open the site, so tell the user to host the site somewhere with the same access rules as the repository.
- The deploy workflow must check out the whole repository, not only the docs folder.

## Done

`.codetour/viewer.json` has `setup: "done"`. Tell the user where the page is and how to preview it.
