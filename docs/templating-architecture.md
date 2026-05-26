# Templating Architecture (Drag-and-Drop)

## Purpose
This document describes how reusable templates are stored, discovered, and applied in the drag‑and‑drop editor.

## Concepts
- **Template**: A reusable layout saved as PVL view files.
- **Territory context**: The territory a template is scoped to. Templates are stored per territory.
- **Model scope**: One of `territory`, `division`, or `location` for property models.
- **Syndication**: Which scopes can consume a template (for property models).

## Storage Model
Templates are stored as PVL view files under a fixed path:

```
/z/pvl/templates/{territoryZuid}/{modelZuid}/{templateKey}.json
/z/pvl/templates/{territoryZuid}/{modelZuid}/{templateKey}.zhtml
/z/pvl/templates/{territoryZuid}/{modelZuid}/{templateKey}.meta.json
```

### Meta File Shape
`{templateKey}.meta.json` contains:

```
{
  "templateKey": "hero-alt",
  "name": "Hero Alt",
  "territoryZuid": "7-xxxx",
  "modelZuid": "6-xxxx",
  "modelScope": "territory" | "division" | "location",
  "syndicatesTo": ["division", "location"],
  "createdAt": "2026-03-01T12:34:56.000Z",
  "updatedAt": "2026-03-01T12:34:56.000Z"
}
```

Notes:
- `modelScope` is required for property models to enable syndication.
- `syndicatesTo` is optional; defaults are derived from `modelScope`.

## Territory Context Resolution
The editor resolves the active territory using:
1. The current item if it is a territory model.
2. The stored property selection from session storage.
3. For division/location models, it fetches the item and reads relational fields
   (division -> territory, location -> division -> territory).

Helpers live in:
- `drag-and-drop/src/lib/pvl-templates.ts`
- `drag-and-drop/src/lib/property-models.ts`
- `drag-and-drop/src/components/side-nav/layout-objects.tsx`

## Discovery Rules
Templates are listed only when:
- The territory matches the resolved territory context.
- The template’s model is compatible with the current model.
- The template’s scope syndicates to the current scope.

### Model Compatibility
Rules are enforced by `canTemplateEntryBeUsedForModel`:
- Exact model match for non‑property models.
- Property models allow cross‑model use based on scope:
  - Territory -> Division and Location
  - Division -> Location

### Scope Compatibility
Rules are enforced by `canTemplateEntryBeUsedForScope`:
- If `modelScope` is known, use the syndication matrix.
- If `modelScope` is unknown, the template is treated as usable for all scopes.

## UI Flows
### Templates Section (Left Panel)
File: `drag-and-drop/src/components/side-nav/layout-objects.tsx`
- Collapsible section labeled **Templates**.
- “New” and “Manage” actions appear only for territory scope.
- “Select Template” opens a modal list (block‑variant style).
- “Apply template” applies to canvas (no auto‑save).

### Create Template
1. Click **New**.
2. Enter a template name.
3. Save.

This writes `.json`, `.zhtml`, `.meta.json` under the template path.
The modal closes after save.

### Apply Template
1. Choose a template in the select modal.
2. Click **Apply template**.

The canvas is replaced with the template layout and marked dirty.
No view save occurs until the user clicks Save.

### Update From Canvas
In the template select modal:
1. Pick a template.
2. Click **Update from canvas**.

This overwrites the template’s `.json` and `.zhtml` with the current canvas.
The modal closes after update.

### Manage Templates
The Manage modal supports:
- Rename (updates meta only)
- Delete (removes json/zhtml/meta)

## Query Refresh
After create/update/rename/delete:
- All `view-files` queries for the instance are invalidated and refetched.
This ensures templates appear immediately across property levels.

## Endpoints
All endpoints are Zesty API endpoints scoped by `instanceZUID`.

### View Files
Base:
```
https://{instanceZUID}.api.zesty.io/v1/web/views
```

Operations used by templating:
- List views:
  - `GET /v1/web/views?status=dev`
- Create view:
  - `POST /v1/web/views`
  - Body: `{ "fileName": "/z/pvl/templates/{territory}/{model}/{key}.json", "code": "...", "type": "ajax-json" }`
  - Body: `{ "fileName": "/z/pvl/templates/{territory}/{model}/{key}.zhtml", "code": "...", "type": "ajax-html" }`
  - Body: `{ "fileName": "/z/pvl/templates/{territory}/{model}/{key}.meta.json", "code": "...", "type": "ajax-json" }`
- Update view:
  - `PUT /v1/web/views/{viewZUID}`
  - Body: `{ "code": "..." }`
- Delete view:
  - `DELETE /v1/web/views/{viewZUID}`

### Content Items (Territory/Division/Location Resolution)
Used to resolve territory relationships:
- `GET /v1/content/models/{modelZUID}/items/{itemZUID}`

## Matching Templates in View Files
Templates are discovered by parsing `fileName` from the view list response.

Matching rules:
1. File path must start with `/z/pvl/templates/`.
2. Expected structure:
   - `/z/pvl/templates/{territoryZuid}/{modelZuid}/{templateKey}.json`
   - `/z/pvl/templates/{territoryZuid}/{modelZuid}/{templateKey}.zhtml`
   - `/z/pvl/templates/{territoryZuid}/{modelZuid}/{templateKey}.meta.json`
3. The `{templateKey}` and file extension determine the template record and its kind.

Implementation details live in:
- `drag-and-drop/src/lib/pvl-templates.ts`
  - `parseTemplateFilePath(...)`
  - `collectTemplateEntries(...)`

## Session Storage
Keys:
- `tsa:territoryTemplatePath` (selected template base path)
- `tsa:lastItemListSearch` (property selection with scope/location)

These help seed template selection and resolve property scope.

## Files of Interest
- `drag-and-drop/src/lib/pvl-templates.ts`
- `drag-and-drop/src/lib/property-models.ts`
- `drag-and-drop/src/components/side-nav/layout-objects.tsx`
- `drag-and-drop/src/components/canvas/canvas.tsx`
