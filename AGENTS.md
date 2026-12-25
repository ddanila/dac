# DAC documentation

Explain how to use the exhibit, what the evidence demonstrates and which
limitations matter. Keep numerical examples, hardware limits and measurements
that explain behavior. Identify the workload or revision for historical results.

Use the catalog, generated reports and interactive views for changing counts
of programs, tests, routines, replays and coverage. Link to those sources.
Adding an item should only need a prose change when it changes what readers
need to know or do.

Describe the current state. Keep an old version, a rejected experiment or a
fixed fault only when its result still teaches the reader something. Git
history keeps the rest. Run `node scripts/check-docs.mjs` after editing prose.

## Iskra research and presentation

Use DAC to inspect, explain and replay verified findings. Run firmware
searches, circuit comparisons and hardware checks in Iskra. Keep the
dependency one-way so research can run without this checkout or a browser.

Use Iskra’s [publication workflow](https://github.com/ddanila/iskra-1256/blob/main/docs/firmware-audit.md#publish-to-dac)
to refresh the workbench. Keep both role maps, their matching audit module,
reader sources and replay files together. Preserve the historical exhibit.

## Working on main

Work directly on `main` by default. Keep commits scoped to the task and
preserve concurrent work. Use a separate branch only when the user asks
or a specific, exceptional need requires isolation.
