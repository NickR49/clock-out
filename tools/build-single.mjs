// Packs the whole game, libraries included, into dist/clock-out.html, which opens with a double-click.
import { build } from 'esbuild';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

const read = f => readFile(f, 'utf8'), safe = s => s.replace(/<\/script/gi, '<\\/script');
const js = (await build({ entryPoints: ['js/main.js'], bundle: true, minify: true, format: 'esm', write: false, charset: 'utf8' })).outputFiles[0].text;
const peer = await read('node_modules/peerjs/dist/peerjs.min.js'), art = {};
for (const id of ['factory', 'metro', 'facility', 'jungle']) art[id] = 'data:image/jpeg;base64,' + (await readFile(`img/${id}.jpg`)).toString('base64');
const TYPES = { webp: 'image/webp', gz: 'application/gzip' }, assets = {}; // js/pbr.js looks here before it asks the network
for (const f of await readdir('assets', { recursive: true })) { const type = TYPES[f.split('.').pop()]; if (type) assets[f.replaceAll('\\', '/')] = `data:${type};base64,` + (await readFile('assets/' + f)).toString('base64'); }
const css = await read('style.css');
let html = await read('index.html');
const swap = (a, b) => { if (!html.includes(a)) throw new Error('index.html no longer contains ' + a); html = html.replace(a, () => b); };
swap('<link rel="stylesheet" href="style.css">', `<style>${css}</style>`);
for (const [f, type] of [['icon-32.png', 'image/png'], ['icon.svg', 'image/svg+xml'], ['icon-180.png', 'image/png']]) swap(`href="img/${f}"`, `href="data:${type};base64,${(await readFile('img/' + f)).toString('base64')}"`);
html = html.replace(/<script type="importmap">.*?<\/script>\n/, '');
swap('<script src="https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js"></script>', `<script>${safe(peer)}</script>\n<script>window.MAP_ART=${JSON.stringify(art)};window.ASSETS=${JSON.stringify(assets)}</script>`);
swap('<script type="module" src="js/main.js"></script>', `<script type="module">${safe(js)}</script>`);
await mkdir('dist', { recursive: true }); await writeFile('dist/clock-out.html', html);
console.log('dist/clock-out.html', Math.round(html.length / 1024) + ' KB');
