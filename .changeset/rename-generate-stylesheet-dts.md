---
"styletyper": minor
---

Rename `generateDts` → `generateStylesheetDts`. The old name was generic enough to import by accident from an unrelated toolchain; the new one matches the `scanModuleStylesheets` / `isModuleStylesheet` family. `generateDts` remains as a `@deprecated` alias (same function, editor strikethrough) and will be removed before 1.0.
