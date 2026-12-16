# Your own plan

On the day screen open **Your plan**, then load a `.json` file or paste the text. It stays on your phone. "Show this plan as text" gives you a working example to edit.

```json
{ "weeks": 8, "week": [
  { "title": "Legs", "steps": [ { "ex": "squat", "sets": 3, "reps": "10 to 15" } ] },
  null, null, null, null, null, null
] }
```

`week` lists seven days, Monday first; `null` is a rest day. The plan starts on the Monday of the current week and repeats for `weeks` (1 to 52, default 8). The file limit is 100 KB.

A **session** is `{ title, steps }` with 1 to 30 steps. Optional: `time` (default `"18:00"`), `minutes` (default 30), `detail`.

A **step** is one of:

| Step | Fields |
| --- | --- |
| Reps | `{ ex, sets, reps }`. `reps` is text: `"12"`, `"8 to 12"`, `"floor"` (the number you set on the day screen) or `"max"` |
| Hold | `{ ex, type: "hold", sets, mode }`. `mode` is `"range"` with `lo` and `hi` seconds, `"max"`, or `"target"` (your own time, `"hollow"` only) |
| Wait | `{ type: "wait", label, seconds }`, 10 to 3600 |

`sets` is 1 to 20, and must be 1 for a `"max"` step. Optional: `rest` in seconds (default 60), `note`, `perSide: true` (means something for reps and `"range"` holds only), `level` 1 to 3 for `"hollow"`.

`ex` is one of `pushup`, `incline`, `ohp`, `pullapart`, `row`, `curl`, `yraise`, `angel`, `hollow`, `hollowtuck`, `hollowlong`, `deadbug`, `sideplank`, `squat`, `splitsquat`, `rdl`, `bridge`.

The sample plan is in [web/plan-data.js](web/plan-data.js).
