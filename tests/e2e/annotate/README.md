# AnnotateStep DOM regression check (manual, local Supabase)

Used to split `AnnotateStep` (2026-12-29) without changing behavior.

1. Build against the local stack (see `docs/ENVIRONMENTS.md`, unset the inherited `VITE_*` vars) and serve `dist/` on :4173.
2. `zsh tests/e2e/annotate/capture-dom.sh <dir-before>` with the old code, then again with the new code into `<dir-after>`.
3. `python3 tests/e2e/annotate/compare-dom.py <dir-before> <dir-after>` must print `TOTAL DISTINTOS 0`.

The script logs in as `dev@local.test`, opens step 2 of inspection `325edf67-...` and captures the outerHTML of the step in 11 UI states (navigation, zoom, image adjustments, blade overlay, filters, side panels, edit popover). The comparison ignores the measured image rect (depends on load timing) and the order of declarations inside `style=""`.
