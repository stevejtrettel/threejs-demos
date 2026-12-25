# Studio prototype

An experiment in how a mathematical demo should be written: page, controls, views, dragging, time, and what recomputes when something changes. **Nothing here is settled or part of `kit/`.** [Overnight handoffs](../../docs/library/overnight/README.md) summarize what testing has supported and what is weak.

```sh
npx vite --config experiments/studio/vite.config.ts   # http://localhost:5200, or set PORT
node experiments/studio/check.mjs                     # every check, a few seconds
npx tsc -p experiments/studio | grep experiments/studio  # types, for these files only
```

| Folder | What is in it |
| --- | --- |
| `core/steps.ts`, `tasks.ts`, `near.ts`, `expression.ts` | Steps, state, background work, picking helpers, typed formulas. No browser needed. |
| `core/`, the rest | Mathematics used by particular demos |
| `web/page.ts`, `view.ts`, `mesh.ts`, `marks.ts`, `page.css` | The page, the 3D view and what can be drawn |
| `web/`, the rest | Demos. Start with `linkage`, `closed` and `sculpt`. |
| `checks/` | Tests and measurements. `keep.ts` and `signals.ts` are rival update models kept for comparison. `original-tiles.ts` and `config-order.ts` contain code extracted from existing demos to measure it. |

The code is dense because it was written quickly to test ideas. Treat it as evidence, not as style.
