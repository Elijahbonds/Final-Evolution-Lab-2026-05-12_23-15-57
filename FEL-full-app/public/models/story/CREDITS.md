# The story's sculpted monsters: where they come from

All of it is FEL's own work, made by the code in `scripts/creatures/storm/`. No outside model, scan, texture, brush, picture or motion was
loaded, copied or traced, and nothing here is a likeness of another work's creature.

- `downpour.glb` (computer), `downpour.lod1.glb` (phone): the Downpour, the storm's mid-boss in Chapter 2. An old street court that the storm
  stood up: its board is the face, its bent pole the neck, falling rain the net, and a lost ball burns in it. Sculpted as solids
  (`downpour.py`), its stone, paint, rust and moss written as sums (`stuff.py`), its water (`water.py`), cut down and baked (`build.py`, free
  Blender and our own reader), its moves written as keys and springs (`downpour.py`, `move.py`), put together by `glb.py` and `phone.mts`.
- `drizzle.glb`, `drizzle.lod1.glb`: the Drizzle, a shower that moved into a lost shoe (`drizzle.py`). The shoe is our own shape and carries no maker's mark.
- `gust.glb`, `gust.lod1.glb`: the Gust, an umbrella that got away in the wind (`gust.py`).
- `skitter.glb`, `skitter.lod1.glb`: the Storm Skitter, a street lamp the wind broke off, its light still on (`skitter.py`).
