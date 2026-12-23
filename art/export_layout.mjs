// Writes the map layouts to JSON for the Blender scripts: node art/export_layout.mjs <folder>
import { writeFileSync, mkdirSync } from 'node:fs';
import { MAPS } from '../js/layout.js';
const out = process.argv[2]; mkdirSync(out, { recursive: true });
for (const id in MAPS) { const { b, ...rest } = MAPS[id].build(); writeFileSync(`${out}/${id}.json`, JSON.stringify({ parts: b.parts, lights: b.lights, ...rest })); console.log(id, b.parts.length); }
