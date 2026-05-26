# App-freestyle template creation notes

Where: `app-freestyle/src/components/container/ParsleyVisualLayout/index.jsx`

Pattern observed:
- They load a views map (`loadDataOptions.views`) and check for the expected view path.
- For `/z/layouts/layouts.json`, if `views[path]` is `undefined`, they create a default view using `ZestyAPI.createView(path, JSON.stringify(DesignObjects))`, then reload data.
- For `/z/layouts/settings.json`, if missing, they fetch headtags and create a settings view with defaults (`showSiteCSS`, `showSiteJS`, `showGlobalHeadTags`, `globalHeadTags`, empty scripts/styles/class lists), then reload data.
- Detection is purely by missing filename in the view map; no extra metadata or IDs are required beyond the view path.

Implication for this repo:
- The “create template if missing” flow should look for the expected view path for the selected item, then create minimal JSON/ZHTML views and reload, just like app-freestyle does for layouts/settings.

## App-freestyle layouts (columns + designs)

Where: `app-freestyle/src/shared/DesignObjects.js` and `app-freestyle/src/components/container/ParsleyVisualLayout/index.jsx`

Pattern observed:
- Layout presets live in `/z/layouts/layouts.json`.
- If the view is missing, they create it with the `DesignObjects` map (columns + designs).
- `DesignObjects` uses a simple map key (ex: `2columns`, `3columns`) with:
  - `type: 'columns'` plus `columns[]` with `{ width, html, classes, droppable }`.
  - `type: 'design'` entries with `html`, `preview`, `classes`.
- Columns include a wrapper `html` and per-column `html` using `*` as placeholder.

Implication for this repo:
- If `/z/layouts/layouts.json` is missing, create it using a small default layouts map.
- Keep layout definitions compatible with our `LayoutDefinition` schema so serialization stays intact.
