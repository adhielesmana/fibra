---
name: MapLibre with Vite
description: Configure MapLibre's Web Worker URL in the Fibra Vite app.
---

Import the MapLibre worker asset with Vite's `?url` suffix and call `maplibregl.setWorkerUrl()` before any map is created. Relying on MapLibre's default sibling worker URL caused worker loading to fail in the proxied Vite preview.

**Why:** the preview proxy and Vite's optimized dependency URL do not preserve the worker's expected sibling path, leaving maps with markers but no rendered tiles.

**How to apply:** when adding another MapLibre map to the Fibra web app, use the configured worker URL from the app entry before creating maps; keep the worker bundled as a static asset for production.
