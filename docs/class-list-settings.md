# Class List Settings (App-Freestyle Parity)

- Storage model: `/z/layouts/settings.json` view, `CanvasSettings.classLists`.
- Persistence: saved via views create/update in `useSaveCanvasSettings` (same pattern as app-freestyle).
- Selector consumption: `useClassListSettings` reads settings (draft-first) for suggestions only; no CSS scraping.
