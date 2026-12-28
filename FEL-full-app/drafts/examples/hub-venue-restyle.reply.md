Here is a night beach look for the Volleyball venue as one Nexus request. It sets the light and sky, stands floodlights at the corners, lines the far side with palms, seats a crowd on the far side and the left, and cheers when you win a point. Everything stays outside the playing area.

```json
{
  "nexusRequest": 1,
  "kind": "venue",
  "title": "Night beach volleyball",
  "target": "volleyball",
  "note": "Dark sky with warm floods. Check the far stand is readable on a phone.",
  "edits": [
    {"op": "venue", "set": {"mood": "nightGame", "backdrop": "ocean", "weather": "night", "paintedSky": true, "intro": "walkIn",
      "sky": {"top": "#071226", "bottom": "#1b2f55", "fog": "#0d1a30", "sun": "#ffd9a0", "ambient": 0.75, "fogDensity": 0.004},
      "ground": {"kind": "sand", "color": "#c9b68a", "line": "#ffffff"}}},
    {"op": "stamp", "stamp": "stamp:floodCorners", "at": [0, 0], "yaw": 0},
    {"op": "row", "item": "kit:nature/tree_palmTall", "from": [-13, -20], "to": [13, -20], "count": 6, "yaw": 0},
    {"op": "place", "item": "crowd:bleacher", "at": [0, -14], "yaw": 0, "scale": 1, "name": "Far stand", "set": {"width": 22, "rows": 5, "gaps": 0.1}},
    {"op": "place", "item": "crowd:bleacher", "at": [-11, 0], "yaw": 90, "scale": 1, "name": "Left stand", "set": {"width": 16, "rows": 3, "gaps": 0.2}},
    {"op": "row", "item": "fixture:lamp", "from": [10, -9], "to": [10, 9], "count": 4, "yaw": 0, "set": {"color": "#ffd9a0", "height": 4.5}},
    {"op": "script", "name": "Point won", "nodes": [
      {"id": "a", "kind": "onScore", "params": {"side": "me"}},
      {"id": "b", "kind": "crowd", "params": {"reaction": "cheer", "strength": 1}},
      {"id": "c", "kind": "banner", "params": {"text": "POINT!", "tone": "you", "seconds": 1.8}}],
      "edges": [{"from": "a", "to": "b"}, {"from": "a", "to": "c"}]}
  ]
}
```

Paste this reply into Nexus Studio (AI builder, Paste from Hub) to review and preview it. I cannot publish it; that stays with you.
