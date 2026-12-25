Here is a small Target Attack game as one Nexus request: twelve shots, a row of four easy targets along the bottom, two pop-up targets in the top corners worth more, and one slider across the middle. A combo every three hits adds 15, and 80 points wins.

```json
{
  "nexusRequest": 1,
  "kind": "mode",
  "title": "Corner Pockets",
  "target": "targetAttack",
  "note": "The win line needs the corners or a combo. Try it with the test bot first.",
  "edits": [
    {"op": "mode", "set": {"name": "Corner Pockets", "round": {"shots": 12}, "combo": {"every": 3, "bonus": 15}, "winLine": 80, "distance": 11}},
    {"op": "row", "kind": "still", "from": [-2.7, 0.6], "to": [2.7, 0.6], "count": 4, "size": 0.55, "points": 10},
    {"op": "target", "kind": "pop", "at": [-3.1, 2.0], "size": 0.35, "points": 25, "pop": {"up": 2.5, "cycle": 4, "offset": 0}},
    {"op": "target", "kind": "pop", "at": [3.1, 2.0], "size": 0.35, "points": 25, "pop": {"up": 2.5, "cycle": 4, "offset": 2}},
    {"op": "target", "kind": "path", "at": [-2.2, 1.3], "size": 0.45, "points": 15, "path": {"to": [2.2, 1.3], "seconds": 3}},
    {"op": "rule", "name": "Hot streak", "nodes": [
      {"id": "a", "kind": "onCombo", "params": {"count": 3}},
      {"id": "b", "kind": "showResult", "params": {"text": "HOT STREAK!", "tone": "good"}}],
      "edges": [{"from": "a", "to": "b"}]}
  ]
}
```

Paste this reply into Nexus Studio (AI builder, Paste from Hub) to review it and test it with the bot. It is practice only, and I cannot publish it.
