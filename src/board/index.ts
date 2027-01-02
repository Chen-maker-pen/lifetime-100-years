import * as THREE from 'three';
import { voices } from '../audio/voices';
import type { JournalRow } from '../living/journal';
import type { Ctx, T2 } from '../living/missions';
import type { Ground } from '../living/streets';
import { keyFor } from '../mood/slot';
import { TEA as THAZIN_TEA } from '../open/thazin';
import { Avatar } from '../thazin/avatar';
import { pathGap } from '../open/homefield';
import { F, homeField, SPOT, STREETS, VILLAGES, type P2 } from '../trip/layout';
import type { Side } from './chess';
import type { CheckersRules } from './checkers';
import { foeOf, FOES, TEA, type Foe, type Word } from './foes';
import { BoardPanel, TITLES } from './panel';
import { begin, over, RULES, think, type GameId, type Move, type Over, type State } from './play';
import type { Ask } from './worker';

// Chess and ကျားကွက် at the tea stalls. A small table with a board stands by
// every one of them, with somebody already sitting at it. The rules are in
// chess.ts and checkers.ts, the thinking in play.ts (off the main thread,
// worker.ts), the people in foes.ts and the screen in panel.ts.
//
// A match keeps a list of its moves, so it can be left and taken up again. Who
// answers the player is asked for in one place, `answer`: a friend's moves can
// come in there as well as the computer's.

export interface BoardHost {
  scene: THREE.Scene;
  ground: Ground;
  p: { x: number; y: number; z: number; heading?: number };
  ctx: Ctx;
  day(): number;
  free(): boolean;
  /** False while nothing may be written down. */
  saving(): boolean;
  walkTo(label: string, at: P2, reach: number, then: () => void): void;
  /** A piece put down on the wood. */
  knock(hard: boolean): void;
}

interface Match { game: GameId; foe: string; rules: CheckersRules; me: Side; moves: { path: number[]; up?: number }[]; /** A move was taken back: no prize. */ soft?: boolean; }
interface Saved {
  version: 1;
  match: Match | null;
  /** What was last chosen. */
  game: GameId; rules: CheckersRules; me: Side;
  won: Record<string, number>; lost: Record<string, number>; drawn: Record<string, number>;
  /** The day each prize was last paid. */
  paid: Record<string, number>;
}
const KEY = keyFor('board.solo');
const fresh = (): Saved => ({ version: 1, match: null, game: 'checkers', rules: { must: true, flying: false }, me: 1, won: {}, lost: {}, drawn: {}, paid: {} });
function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    return raw?.version === 1 ? { ...fresh(), ...raw } : fresh();
  } catch { return fresh(); }
}

const WHY: Record<Over['why'], T2> = {
  mate: ['ဘုရင် ပြေးစရာ မရှိတော့ဘူး', 'Checkmate'],
  stuck: ['ရွှေ့စရာ မကျန်တော့ဘူး', 'No move left to make'],
  stalemate: ['ရွှေ့စရာ မရှိပေမဲ့ ဘုရင် မခွေမိဘူး', 'Stalemate: no move, and no check'],
  repeat: ['ဒီအနေအထား သုံးခါ ရောက်ပြီ', 'The same position for the third time'],
  quiet: ['အကြာကြီး ဘာမှ မစားကြဘူး', 'Nothing has been taken for a long while'],
  bare: ['ဘယ်သူမှ နိုင်အောင် အကောင် မလောက်တော့ဘူး', 'Too few pieces left for anyone to win'],
};

/** From the middle of the table to either seat, m. */
const SEAT = 0.72;
const TOP = 0.5;
/** Somebody sits at a table while the player is this near, m. */
const NEAR = 45;

interface Table { at: P2; /** From the player's seat to the other one. */ dir: P2; y: number; root: THREE.Group; foe: number; place: T2; }

export function createBoards(host: BoardHost) {
  const { scene, ground, p, ctx } = host;
  const save = load();
  /** A match that is over is not taken up again. */
  const keep = () => {
    if (!host.saving()) return;
    try { localStorage.setItem(KEY, JSON.stringify({ ...save, match: end ? null : save.match })); } catch { /* storage blocked */ }
  };
  const dist = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);

  // ----- The tables
  const wood = new THREE.MeshStandardMaterial({ color: '#6a4528', roughness: 0.75 });
  const plastic = new THREE.MeshStandardMaterial({ color: '#2f6fb0', roughness: 0.6 });
  const shapes = {
    top: new THREE.BoxGeometry(0.66, 0.05, 0.66), leg: new THREE.BoxGeometry(0.05, TOP - 0.05, 0.05), board: new THREE.BoxGeometry(0.46, 0.022, 0.46),
    stool: new THREE.CylinderGeometry(0.15, 0.18, 0.36, 12), man: new THREE.CylinderGeometry(0.02, 0.02, 0.012, 12),
  };
  const face = (() => {
    const e = document.createElement('canvas');
    e.width = e.height = 256;
    const c = e.getContext('2d')!;
    c.fillStyle = '#4a2410';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 64; i++) { c.fillStyle = (i + (i >> 3)) & 1 ? '#6e4024' : '#ecd2a0'; c.fillRect(8 + (i & 7) * 30, 8 + (i >> 3) * 30, 30, 30); }
    const t = new THREE.CanvasTexture(e);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
  })();
  const caps = [new THREE.MeshStandardMaterial({ color: '#c22a38', roughness: 0.4, metalness: 0.2 }), new THREE.MeshStandardMaterial({ color: '#f2e8d0', roughness: 0.4, metalness: 0.2 })];
  function build(t: Table) {
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; t.root.add(o); };
    add(shapes.top, wood, 0, TOP - 0.025, 0);
    for (const x of [-0.27, 0.27]) for (const z of [-0.27, 0.27]) add(shapes.leg, wood, x, (TOP - 0.05) / 2, z);
    add(shapes.board, face, 0, TOP + 0.011, 0, false);
    for (const z of [-SEAT, SEAT]) add(shapes.stool, plastic, 0, 0.18, z);
    const start = begin('checkers', save.rules).b;
    caps.forEach((m, i) => {
      const list = [...start.keys()].filter((s) => Math.sign(start[s]) === (i ? 1 : -1));
      const o = new THREE.InstancedMesh(shapes.man, m, list.length);
      list.forEach((s, k) => o.setMatrixAt(k, new THREE.Matrix4().makeTranslation(((s & 7) - 3.5) * 0.054, TOP + 0.028, ((s >> 3) - 3.5) * 0.054)));
      t.root.add(o);
    });
    // the player's seat is on the table's own +z side
    t.root.rotation.y = Math.atan2(-t.dir.x, -t.dir.z);
    t.root.position.set(t.at.x, t.y, t.at.z);
    t.root.visible = false;
    scene.add(t.root);
  }
  /** The nearest level, open spot to `by` for a table and two people, at least `off` from it. */
  function spot(by: P2, off: number): { at: P2; dir: P2 } | null {
    for (let d = off; d < off + 9; d += 0.5) for (let a = 0; a < 12; a++) {
      const at = { x: by.x + Math.cos(a * Math.PI / 6) * d, z: by.z + Math.sin(a * Math.PI / 6) * d };
      // not in the traffic, nor in under somebody's house
      if (STREETS.some((s) => pathGap(at.x, at.z, [s.a, s.b]) < s.w / 2 + 0.9) || homeField.homes.some((h) => dist(h, at) < 7)) continue;
      const y = ground.surface(at.x, at.z);
      for (const dir of [{ x: 1, z: 0 }, { x: 0, z: 1 }]) {
        let ok = true;
        // room to get round it as well
        for (let u = -1.6; ok && u <= 1.6; u += 0.4) for (let w = -0.9; ok && w <= 0.9; w += 0.45) {
          const x = at.x + dir.x * u - dir.z * w, z = at.z + dir.z * u + dir.x * w;
          ok = ground.walkable(x, z, y) && Math.abs(ground.surface(x, z, y) - y) < 0.12;
        }
        if (ok) return { at, dir };
      }
    }
    return null;
  }
  const tables: Table[] = [];
  const places: [P2, number, T2][] = [
    // by the market, a minute's walk from the player's own door
    [F(-3.4, -36), 0, ['သဇင်ရွာဈေး', 'Thazin market']],
    [F(THAZIN_TEA.x, THAZIN_TEA.z), 3.4, ['သဇင် လက်ဖက်ရည်ဆိုင်', 'Thazin tea stall']],
    ...VILLAGES.map((v): [P2, number, T2] => [v.tea, 3.4, [`${v.my} လက်ဖက်ရည်ဆိုင်`, `${v.en} tea stall`]]),
    [{ x: SPOT.teaShop.x, z: SPOT.teaShop.z - 7 }, 0, ['မန္တလေး လက်ဖက်ရည်ဆိုင်', 'Mandalay tea shop']],
  ];
  places.forEach(([by, off, place], i) => {
    const s = spot(by, off);
    if (!s) return;
    const t: Table = { ...s, y: ground.surface(s.at.x, s.at.z), root: new THREE.Group(), foe: i % FOES.length, place };
    build(t);
    tables.push(t);
  });
  // solid, like any other table
  const open = ground.walkable;
  ground.walkable = (x, z, ...rest) => !tables.some((t) => Math.abs(x - t.at.x) < 0.45 && Math.abs(z - t.at.z) < 0.45) && open(x, z, ...rest);
  const seat = (t: Table, side: 1 | -1): P2 => ({ x: t.at.x + t.dir.x * SEAT * side, z: t.at.z + t.dir.z * SEAT * side });
  const nearest = () => tables.reduce<Table | null>((a, b) => (!a || dist(b.at, p) < dist(a.at, p) ? b : a), null);

  // ----- Whoever sits there
  const bodies = new Map<string, Avatar>();
  let shown: Avatar | null = null;
  function body(f: Foe) {
    let a = bodies.get(f.id);
    if (!a) {
      a = new Avatar(f.look);
      a.who = f.name[0];
      a.work = 'sit';
      a.lounging = true;
      a.root.visible = false;
      scene.add(a.root);
      bodies.set(f.id, a);
    }
    return a;
  }
  /** Who is at this table now: the one being played, or whoever likes to sit there. */
  const sitter = (t: Table) => (at === t ? foe : save.match ? foeOf(save.match.foe) : FOES[t.foe]);

  // ----- A match
  const panel = new BoardPanel();
  let at: Table | null = null;
  let foe: Foe = FOES[0];
  let state: State | null = null;
  let seen: string[] = [];
  let last: Move | null = null;
  let taken: number[] = [];
  let end: { over: Over | null; paid: number } | null = null;
  let says: T2 | null = null;
  /** Counts questions, so that an answer to an old one is thrown away. */
  let asked = 0;
  let worker: Worker | null = null;
  const timers = new Set<number>();
  const later = (ms: number, then: () => void) => { const id = window.setTimeout(() => { timers.delete(id); then(); }, ms); timers.add(id); };

  const any = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];
  function speak(w: Word) {
    says = any(foe.says[w]);
    voices.say(foe.name[0], `“${says[0]}”`);
  }
  const tally = (f: Foe, game = save.game) => `${game}.${f.id}`;
  const paid = (f: Foe, game = save.game) => save.paid[tally(f, game)] === host.day();

  /** Plays the moves written down so far, from the beginning. */
  function replay(m: Match) {
    state = begin(m.game, m.rules);
    seen = [RULES[m.game].key(state)];
    taken = [];
    last = null;
    end = null;
    for (const q of m.moves) {
      const move = RULES[m.game].moves(state).find((x) => x.up === q.up && x.path.join() === q.path.join());
      if (!move) return false;
      apply(m.game, move);
    }
    return true;
  }
  function apply(game: GameId, move: Move) {
    for (const t of move.takes) taken.push(state!.b[t]);
    state = RULES[game].play(state!, move);
    seen.push(RULES[game].key(state));
    last = move;
  }

  function setup() {
    asked++;
    panel.setup({
      game: save.game, foe, rules: save.rules,
      score: (f) => ({ won: save.won[tally(f)] ?? 0, lost: save.lost[tally(f)] ?? 0 }),
      paid,
      pick(c) {
        if (c.game) save.game = c.game;
        if (c.rules) save.rules = c.rules;
        if (c.foe && c.foe !== foe) foe = c.foe;
        keep();
        setup();
      },
      start: () => start('hello'),
    });
  }
  function start(word: Word) {
    asked++;
    save.match = { game: save.game, foe: foe.id, rules: { ...save.rules }, me: save.me, moves: [] };
    replay(save.match);
    speak(word);
    keep();
    draw();
    answer();
  }

  function status(m: Match): T2 {
    if (state!.turn !== m.me) return [`${foe.name[0]} စဉ်းစားနေတယ်…`, `${foe.name[1]} is thinking…`];
    if (RULES[m.game].check(state!)) return ['ဘုရင် ခွေခံနေရတယ်! ကာပါ', 'You are in check!'];
    const moves = RULES[m.game].moves(state!);
    if (m.game === 'checkers' && m.rules.must && moves.every((x) => x.takes.length)) return ['မင်းအလှည့်။ စားရမယ်', 'Your turn: you must capture'];
    return m.me === 1 ? ['မင်းအလှည့် (အဖြူ)', 'Your turn (white)'] : [`မင်းအလှည့် (${m.game === 'chess' ? 'အမည်း' : 'အနီ'})`, `Your turn (${m.game === 'chess' ? 'black' : 'red'})`];
  }
  function draw(move: Move | null = null) {
    const m = save.match!;
    const s = state!;
    const mine = s.turn === m.me && !end;
    const k = m.game === 'chess' && RULES.chess.check(s) ? s.b.indexOf(6 * s.turn) : -1;
    const ending = () => {
      const won = end!.over ? end!.over.won : -m.me;
      const why: T2 = end!.over ? WHY[end!.over.why] : ['အရှုံးပေးလိုက်တယ်', 'You gave up'];
      const money: T2 = end!.paid > 0 ? [` · +${end!.paid.toLocaleString('en-US')} Ks`, ` · +${end!.paid.toLocaleString('en-US')} Ks`] : end!.paid < 0 ? [` · လက်ဖက်ရည်ဖိုး −${TEA} Ks`, ` · the tea is on you, −${TEA} Ks`] : ['', ''];
      return {
        title: (won === m.me ? ['နိုင်ပြီ!', 'You win!'] : won ? ['ရှုံးသွားပြီ', 'You lose'] : ['သရေ', 'A draw']) as T2,
        text: [why[0] + money[0], why[1] + money[1]] as T2, tone: won === m.me ? 'won' as const : won ? 'lost' as const : 'draw' as const,
      };
    };
    panel.table({
      game: m.game, foe, me: m.me, state: s, moves: mine ? RULES[m.game].moves(s) : [], last, check: k, taken, says,
      status: end ? ['', ''] : status(m), over: end && ending(), canUndo: mine && m.moves.length >= 2,
      play: (x) => { made(x); answer(); },
      undo() {
        m.moves.splice(-2);
        m.soft = true;
        replay(m);
        says = null;
        keep();
        draw();
      },
      resign: () => finish(null),
      again: () => { save.me = -m.me as Side; start('again'); },
      change() { save.me = -m.me as Side; setup(); },
    }, move);
  }

  /** A move is on the board, whoever made it. */
  function made(x: Move) {
    const m = save.match!;
    const by = state!.turn;
    apply(m.game, x);
    m.moves.push({ path: x.path, ...(x.up && { up: x.up }) });
    later(200 + x.path.length * 90, () => host.knock(x.takes.length > 0));
    const done = over(m.game, state!, seen);
    if (done) { finish(done, x); return; }
    const check = RULES[m.game].check(state!);
    const big = m.game === 'chess' ? x.takes.length && Math.abs(taken[taken.length - 1]) > 1 : x.takes.length;
    if (by !== m.me && check) speak('check');
    else if (big && Math.random() < 0.5) speak(by === m.me ? 'ouch' : 'takes');
    else if (m.moves.length % 6 === 0) says = null;
    keep();
    draw(x);
  }
  function finish(done: Over | null, move: Move | null = null) {
    const m = save.match!;
    asked++;
    const won = done ? done.won : -m.me;
    const k = tally(foe, m.game);
    let money = 0;
    if (won === m.me) {
      save.won[k] = (save.won[k] ?? 0) + 1;
      if (!m.soft && !paid(foe, m.game)) {
        save.paid[k] = host.day();
        money = foe.prize;
        ctx.earn(money, [`${TITLES[m.game][0]} နိုင်လို့`, `Won at ${TITLES[m.game][1].toLowerCase()}`]);
      }
    } else if (won) {
      save.lost[k] = (save.lost[k] ?? 0) + 1;
      if (ctx.money() >= TEA && ctx.pay(TEA, ['လက်ဖက်ရည်ဖိုး', 'The loser’s tea'])) money = -TEA;
    } else save.drawn[k] = (save.drawn[k] ?? 0) + 1;
    end = { over: done, paid: money };
    speak(won === m.me ? 'lost' : won ? 'won' : 'draw');
    draw(move);
    keep();
    ctx.keep();
  }

  /** The other one's move, when it is their turn. */
  function answer() {
    const m = save.match;
    if (!m || end || !state || state.turn === m.me) return;
    const id = ++asked;
    const ask: Ask = { id, game: m.game, state, seen, skill: foe.skill[m.game] };
    const from = performance.now();
    const got = (move: Move) => {
      if (id !== asked) return;
      // nobody answers at once, and the last piece is still on its way
      later(Math.max(0, 750 + Math.random() * 500 - (performance.now() - from)), () => { if (id === asked && panel.isOpen) made(move); });
    };
    const here = () => later(60, () => { if (id === asked) got(think(ask.game, ask.state, ask.seen, ask.skill)); });
    try {
      worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<{ id: number; move: Move }>) => { if (e.data.id === id) got(e.data.move); };
      worker.onerror = () => { worker = null; here(); };
      worker.postMessage(ask);
    } catch { here(); }
  }

  // ----- Sitting down and getting up
  function sit(t: Table, then: () => void) {
    host.walkTo('ထိုင် / Sit down', { x: seat(t, -1).x - t.dir.x * 0.55, z: seat(t, -1).z - t.dir.z * 0.55 }, 0.5, () => {
      if (!host.free()) return;
      const next = sitter(t);
      at = t;
      foe = next;
      then();
    });
  }
  function resume() {
    const m = save.match!;
    if (!replay(m)) { save.match = null; setup(); return; }
    save.game = m.game;
    says = null;
    draw();
    answer();
  }
  panel.onClose = () => {
    asked++;
    for (const id of timers) clearTimeout(id);
    timers.clear();
    voices.hush();
    if (end) { save.match = null; end = null; }
    keep();
    // up from the stool, and a step back from it
    if (at) { const s = seat(at, -1); p.x = s.x - at.dir.x * 0.5; p.z = s.z - at.dir.z * 0.5; }
    at = null;
  };

  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  const middle = new THREE.Vector3();
  const near = () => { const t = nearest(); return t && dist(t.at, p) < 30 ? t : null; };
  const things = [{
    id: 'boardgame', r: 1,
    pos: () => { const t = near(); return t && !panel.isOpen ? middle.set(t.at.x, t.y + 0.7, t.at.z).clone() : null; },
    name: () => 'စစ်တုရင်၊ ကျားကွက် · Chess and checkers',
    state: () => { const t = near(); const f = t && sitter(t); return f ? `${f.name[0]} စောင့်နေတယ် · ${f.name[1]} is waiting for a game` : ''; },
    menu: () => {
      const t = near();
      if (!t || !host.free() || panel.isOpen) return [];
      const m = save.match;
      return [
        ...(m ? [{ my: `${TITLES[m.game][0]} ပွဲကို ဆက်ကစားမယ်`, en: `Go on with the ${TITLES[m.game][1].toLowerCase()} match`, ok: true, go: () => sit(t, resume) }] : []),
        ...(['chess', 'checkers'] as GameId[]).map((g) => ({ my: `${TITLES[g][0]} ကစားမယ်${m ? ' (အသစ်)' : ''}`, en: `Play ${TITLES[g][1].toLowerCase()}${m ? ' (a new match)' : ''}`, ok: true, go: () => sit(t, () => { save.game = g; setup(); }) })),
      ];
    },
  }];

  return {
    things, tables, panel,
    get isOpen() { return panel.isOpen; },
    /** Where to go for a game, for the journal and the gold ring. */
    goal(): { my: string; en: string; at: P2; /** From the player's seat to the other one. */ dir: P2 } | null {
      const t = nearest();
      return t && { my: `စစ်တုရင်၊ ကျားကွက် · ${t.place[0]}`, en: `Chess and checkers, ${t.place[1]}`, at: t.at, dir: t.dir };
    },
    row(track: () => void, tracked: boolean): JournalRow[] {
      const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
      const w = sum(save.won), l = sum(save.lost);
      return [{ title: ['စစ်တုရင်၊ ကျားကွက်', 'Chess and checkers'], text: [`လက်ဖက်ရည်ဆိုင်တိုင်းနဲ့ သဇင်ရွာဈေး${w + l ? ` · ${w} ပွဲနိုင်၊ ${l} ပွဲရှုံး` : ''}`, `at every tea stall and Thazin market${w + l ? ` · won ${w}, lost ${l}` : ''}`], track, tracked }];
    },
    key: (code: string) => panel.key(code),
    /** Over the player's shoulder, with whoever they play left of the board. */
    camera() {
      if (!at || !panel.isOpen) return null;
      const s = { x: -at.dir.z, z: at.dir.x };
      const aside = window.innerWidth > 900 ? 1 : 0;
      eye.set(at.at.x - at.dir.x * 1.15 + s.x * 1.35, at.y + 1.5, at.at.z - at.dir.z * 1.15 + s.z * 1.35);
      look.set(at.at.x + at.dir.x * 0.5 + s.x * aside, at.y + 0.72, at.at.z + at.dir.z * 0.5 + s.z * aside);
      return { kind: 'still' as const, pos: eye, at: look };
    },
    update(dt: number, deserted: boolean) {
      if (panel.isOpen && (!host.free() || deserted)) panel.close();
      if (panel.isOpen && at) {
        const s = seat(at, -1);
        p.x = s.x;
        p.z = s.z;
        p.heading = Math.atan2(-at.dir.x, -at.dir.z);
      }
      for (const t of tables) t.root.visible = dist(t.at, p) < 70;
      const t = at ?? nearest();
      const who = t && !deserted && dist(t.at, p) < NEAR ? body(sitter(t)) : null;
      if (shown && shown !== who) shown.root.visible = false;
      shown = who;
      if (!who || !t) return;
      const s = seat(t, 1);
      who.root.visible = true;
      who.root.position.set(s.x, t.y + 0.24, s.z);
      who.root.rotation.y = Math.atan2(t.dir.x, t.dir.z);
      who.update(dt, 0, 0, false);
    },
    debug: { save, get state() { return state; }, get end() { return end; }, sit, setup, start, redraw: () => draw() },
  };
}
