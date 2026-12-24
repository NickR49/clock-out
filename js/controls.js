// Which key or mouse button does what, and the screen where players change it.
// Keys go by where they sit on the keyboard (KeyboardEvent.code). Mouse buttons are Mouse0 to Mouse4, the wheel is WheelUp and WheelDown.

/** id: [name, first choice, second choice, held down to use] */
export const ACTIONS = {
  forward: ['Forward', 'KeyW', 'ArrowUp', 1], back: ['Back', 'KeyS', 'ArrowDown', 1], left: ['Left', 'KeyA', 'ArrowLeft', 1], right: ['Right', 'KeyD', 'ArrowRight', 1], jump: ['Jump', 'Space', ''], crouch: ['Crouch', 'KeyC', 'ControlLeft', 1],
  fire: ['Fire', 'Mouse0', '', 1], aim: ['Aim, put grenade away', 'Mouse2', '', 1], reload: ['Reload', 'KeyR', ''], grenade: ['Grenade, hold to aim', 'KeyG', 'Digit4', 1], scores: ['Scores', 'Tab', '', 1],
  primary: ['Primary weapon', 'Digit1', ''], secondary: ['Secondary weapon', 'Digit2', ''], melee: ['Melee weapon', 'Digit3', ''], next: ['Next weapon', 'WheelDown', ''], previous: ['Previous weapon', 'WheelUp', ''], last: ['Last used weapon', 'KeyQ', ''],
};
const GROUPS = [['Moving', ['forward', 'back', 'left', 'right', 'jump', 'crouch']], ['Fighting', ['fire', 'aim', 'reload', 'grenade', 'scores']], ['Switching weapon', ['primary', 'secondary', 'melee', 'next', 'previous', 'last']]];
const IDS = Object.keys(ACTIONS), VALID = /^(Mouse[0-4]|Wheel(Up|Down)|[A-Z][A-Za-z0-9]{0,24})$/;
export const standard = () => Object.fromEntries(IDS.map(id => [id, ACTIONS[id].slice(1, 3)]));
/** Makes saved choices safe to use: every action present, no key on two actions. */
export function tidy(saved) {
  const used = new Set(), out = {}, take = c => (typeof c === 'string' && VALID.test(c) && !used.has(c) ? (used.add(c), c) : ''), has = id => Array.isArray(saved?.[id]);
  for (const id of IDS) if (has(id)) out[id] = [take(saved[id][0]), take(saved[id][1])]; for (const id of IDS) if (!has(id)) out[id] = ACTIONS[id].slice(1, 3).map(take); return out;
}
export const actionOf = (keys, code) => IDS.find(id => keys[id].includes(code));

const NAMES = { Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse back', Mouse4: 'Mouse forward', WheelUp: 'Wheel up', WheelDown: 'Wheel down', ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', PageUp: 'Page up', PageDown: 'Page down',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Backquote: '`', Comma: ',', Period: '.', Slash: '/', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .', NumpadEnter: 'Num Enter' };
let layout = null; navigator.keyboard?.getLayoutMap?.().then(m => { layout = m; }).catch(() => {}); // the letters printed on this keyboard, where the browser tells us
export function codeName(c) {
  if (!c) return 'Not set'; const seen = layout?.get(c); if (seen?.trim()) return seen.length === 1 ? seen.toUpperCase() : seen; if (NAMES[c]) return NAMES[c];
  let m; if ((m = /^(?:Key|Digit)(.)$/.exec(c))) return m[1]; if ((m = /^Numpad(.+)$/.exec(c))) return 'Num ' + m[1]; if ((m = /^(Control|Shift|Alt)(Left|Right)$/.exec(c))) return m[2] + ' ' + (m[1] === 'Control' ? 'Ctrl' : m[1]); return c;
}
/** how to name an action's key in a sentence */
export const keyName = (keys, id) => codeName(keys[id].find(Boolean));

/** Draws the list into root. keys is changed in place, and changed() is called after each change. */
export function controlScreen(root, keys, changed) {
  let wait = null, note = null, swallow = '';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const draw = focus => {
    root.replaceChildren(...GROUPS.map(([title, ids]) => {
      const f = el('fieldset'); f.append(el('legend', '', title));
      for (const id of ids) {
        const row = el('div', 'bind'); row.append(el('span', '', ACTIONS[id][0]));
        keys[id].forEach((c, i) => { const on = wait?.id === id && wait.i === i, b = el('button', on ? 'on' : c ? '' : 'none', on ? 'Press a key' : c ? codeName(c) : i ? 'Add' : 'Not set'); b.type = 'button'; b.dataset.slot = id + i; b.setAttribute('aria-label', `${ACTIONS[id][0]}, ${i ? 'second' : 'first'} key: ${on ? 'press a key' : codeName(c)}`); b.onclick = () => { wait = { id, i }; note = null; draw(id + i); }; row.append(b); });
        if (wait?.id === id) { const p = el('p', 'note', 'Press a key, scroll, or click the box with a mouse button. Esc cancels. '); if (keys[id][wait.i]) { const x = el('button', 'link', 'Remove this key'); x.type = 'button'; x.dataset.remove = 1; p.append(x); } row.append(p); }
        else if (note?.id === id) { const p = el('p', 'note', note.text); p.setAttribute('role', 'status'); row.append(p); }
        f.append(row);
      } return f;
    }));
    if (focus) root.querySelector(`[data-slot="${focus}"]`)?.focus({ preventScroll: true });
  };
  const stop = text => { const { id, i } = wait; note = text ? { id, text } : null; wait = null; draw(id + i); };
  const set = code => {
    const { id, i } = wait, was = actionOf(keys, code), left = []; let text = '';
    if (/^Wheel/.test(code) && ACTIONS[id][3]) return stop('The wheel cannot be held down, so it does not work for this one.');
    if (/^(Meta|OS|CapsLock|Fn)/.test(code) || !VALID.test(code)) return stop('The browser keeps that key for itself. Pick another one.');
    for (const other of IDS) keys[other] = keys[other].map(c => (c === code ? '' : c)); keys[id][i] = code;
    if (was && was !== id) { left.push(...keys[was].filter(Boolean)); text = `${codeName(code)} was on "${ACTIONS[was][0]}", which ${left.length ? 'still has ' + codeName(left[0]) : 'now has no key'}.`; }
    if (/^Control/.test(code)) text += ' On Windows, Ctrl with W closes the browser tab, so keep those two apart.'; changed(); stop(text.trim());
  };
  const eat = e => { e.preventDefault(); e.stopPropagation(); };
  addEventListener('keydown', e => { if (!wait) return; eat(e); if (e.repeat) return; swallow = e.code; e.code === 'Escape' ? stop() : set(e.code); }, true);
  addEventListener('keyup', e => { if (swallow && e.code === swallow) { swallow = ''; eat(e); } }, true);
  addEventListener('mousedown', e => {
    if (swallow === 'mouse') swallow = ''; if (!wait) return; const t = e.target.closest?.('[data-slot],[data-remove]'), mine = t?.dataset.slot === wait.id + wait.i;
    if (e.button === 0 && !mine && !t?.dataset.remove) { stop(); return; } eat(e); swallow = 'mouse'; if (t?.dataset.remove) { keys[wait.id][wait.i] = ''; changed(); stop(); } else set('Mouse' + e.button);
  }, true);
  addEventListener('mouseup', e => { if (swallow === 'mouse') { eat(e); setTimeout(() => { if (swallow === 'mouse') swallow = ''; }, 60); } }, true);
  for (const n of ['click', 'auxclick', 'contextmenu']) addEventListener(n, e => { if (swallow === 'mouse') eat(e); }, true);
  addEventListener('wheel', e => { if (wait && e.deltaY) { eat(e); set(e.deltaY > 0 ? 'WheelDown' : 'WheelUp'); } }, { passive: false, capture: true });
  draw(); return { draw: () => { wait = note = null; draw(); } };
}
