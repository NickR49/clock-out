# Clock Out

A cartoon first person team shooter that runs in the browser. Two teams, Rust and Cobalt, fight over a factory, a metro station, an underground facility and a jungle.

- **Modes:** team deathmatch, king of the hill, capture the flag
- **Online:** one player hosts and shares a five character code. Up to 6v6. Everyone picks their own team, so friends can play together against bots, which fill the empty places
- **Weapons:** nine guns modelled on real ones, each with attachments its real counterpart takes. You pick a primary and secondary before the match and again every time you are knocked out
- **Melee:** a machete or a pipe wrench, on every map, next to your two guns
- **Grenades:** frag, smoke or stun, two per life. Hold G to aim, let go to throw, right click to put it away (all keys here are the standard ones). Ammo boxes refill them
- **The jungle fights back:** crocodiles patrol the river, anacondas rest in the caves and by the great trees, and leaf mats hide pits full of spikes. They harm both teams, and the animals can be shot. Hold W at a vine to climb it

## Play it

- `npm start` serves the game at http://localhost:8080. There is nothing to install first.
- `npm install && npm run build` makes `dist/clock-out.html`, a single file that opens with a double-click.
- Any static web host works too, such as GitHub Pages. There is no server code.

The game needs a keyboard, a mouse and WebGL 2. Every control can be changed under Settings and controls, mouse buttons and wheel included.

## How it is put together

| File | What is in it |
| --- | --- |
| `js/data.js` | Weapons, attachments, modes and player numbers. Balance the game here |
| `js/layout.js` | The four maps as plain boxes: what you can stand on and what stops a bullet |
| `js/world.js` | Collision and bot navigation |
| `js/stage.js`, `js/pbr.js`, `js/post.js` | How a map is lit and drawn: baked light, reflections, shadows, glow and colour |
| `js/guns.js`, `js/people.js`, `js/models.js` | Weapons, characters, and pickups |
| `js/main.js` | Match flow, movement, shooting, bots, rules, menus and HUD |
| `js/wildlife.js` | Crocodiles and anacondas |
| `js/controls.js` | Key and mouse button choices, and the screen that changes them |
| `js/net.js` | PeerJS hosting and joining |
| `js/fx.js`, `js/audio.js` | Effects and synthesised sound |
| `assets/` | Textures, map meshes, light maps and characters |
| `art/` | The Python scripts that make everything in `assets/`. See [docs/visual-overhaul.md](docs/visual-overhaul.md) |

Graphics quality is under Settings. The game also lowers its resolution by itself when frames run late, and raises it again when there is time to spare.

## How online play works

The host's browser registers with the free PeerJS matchmaking server under the join code. Everyone else connects straight to the host, who passes state along, runs the bots and keeps score.

- If the host leaves, the match ends.
- Each player's own browser decides what it hit and what hurt it. That feels quick, and it also means a determined player could cheat, so play with people you know.
- Some strict office and school networks block direct connections.
- To use your own PeerJS server, set `window.PEER_OPTIONS` before the PeerJS script in `index.html`.
