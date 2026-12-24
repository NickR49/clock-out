# Visual overhaul: how it works and where it stands

Goal: make Clock Out look as close to a big-budget shooter as a browser allows, while keeping the bright, chunky cartoon style.

## Pipeline

Everything you see is made by scripts in `art/` and saved in `assets/`. Nothing comes from an asset library.

| Step | Command | Result |
| --- | --- | --- |
| Set up | `python3 -m venv bl && bl/bin/pip install bpy pyoidn numpy pillow scipy scikit-image` | Blender as a Python module, plus the light map denoiser |
| Surfaces | `python art/textures.py [names]` | `assets/tex/*_{c,n,r}.webp`: colour, relief, and shade / roughness / metal |
| Signs | `python art/signs.py PassionOne.ttf` | sign and poster sheet |
| Sky | `python art/sky.py` | evening panorama, and the jungle's treetops and haze |
| Layout | `node art/export_layout.mjs /tmp/layout` | the boxes from `js/layout.js` as JSON |
| Look at a map | `python art/build_map.py factory --view 0 1` | Cycles stills in `/tmp` |
| Moving parts | `python art/build_map.py metro --props` | `assets/models/<map>.bin.gz`: the train, the reactor ring, the leaf mats over the pits |
| Characters | `python art/people.py` | `assets/models/people.bin.gz` |
| Bake a map | `python art/build_map.py factory --bake --size 4096 --samples 32` | `assets/maps/factory.{bin.gz,webp}` |

`js/layout.js` is the truth for collision. `art/map_<name>.py` decides what each box looks like and adds dressing that never blocks a path: within about 0.35 m of a wall, above 2.2 m, or on top of something solid.

The jungle's ground and rocks are one surface grown over the boxes with noise (`terrain` in `art/map_jungle.py`), so it stays close to what you collide with. Leaves are real geometry, coloured per plant, and half transparent while baking so the forest floor is not black.

## At runtime

- `js/pbr.js` patches the standard material. Buildings read a light map, moving things read a grid of light probes, and both use reflections photographed from a few spots when the map loads. Only the sun is lit live.
- `js/stage.js` loads a map, keeps one still sun shadow of the building and a second shadow for moving things, and draws the mirrored view for polished and wet floors.
- `js/post.js` adds contact shading, sun shafts, the first person weapon, glow, colour and edge smoothing, with four quality levels.

## Status

Done: all four maps, characters, weapons, effects, menu, quality levels, single file build.

Ideas for later: hit reactions on characters, a kill camera, and more variety in the crews.
