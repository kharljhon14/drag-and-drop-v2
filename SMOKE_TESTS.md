# Smoke Tests (Manual)

Run these after lint/build changes to confirm no regressions.

## Canvas + editor

- Canvas loads without errors.
- Clicking a canvas element selects it.
- Inspector/sheets show the correct controls for the selected element.
- Drag from element bank to canvas works.
- Reorder/move elements within the canvas works.
- Delete drop zone removes elements.
- Undo/redo (if enabled) works.

## Editing

- Text/paragraph/WYSIWYG edits update the preview.
- Class selector shows suggestions and applies chips.
- Connect Content binds/unbinds reliably.
- Custom headtags dialog toggles apply in canvas.

## Save/export

- Save completes successfully.
- JSON/ZHTML outputs remain valid.
- Reloading restores the same layout and settings.
