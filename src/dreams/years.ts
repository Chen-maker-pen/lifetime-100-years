import * as THREE from 'three';
import type { MoodHost, MoodThing, Stakes, Wager } from '../mood/types';
import type { TalkLine } from '../open/people';
import { GARAGE } from '../race/courses';
import { Avatar } from '../thazin/avatar';
import { myNum } from '../trip/ui';
import type { DreamState } from './state';
import { given, lent, repaid, WATCHMAKER } from './words';

// A life, in whole years. Nothing of everyday life costs any: they are lost
// only in a contest that has been lost, and what there is to lose is said
// before it begins. Money buys them back at the watch-mender's stall, for the
// player or for Grandpa. Each one bought makes the next dearer, so that a good
// harvest never turns into a heap of years. At nothing left it is not over:
// Grandpa lends his own.

/** Years lost with a dream's contest, and with a hard one. */
const STAKE: Record<Wager, number> = { dream: 1, hard: 3 };
/** A dream's prize buys about one year; a hard one's, two or more. */
const DREAM_PRIZE = 50_000;
const HARD_PRIZE = (n: number) => 80_000 + n * 2;
const FIRST = 50_000, STEP = 10_000, MOST = 300_000;
/** Years given to Grandpa that still make him stronger. */
export const STRONG = 5;

export const ks = (n: number) => `${Math.round(n).toLocaleString('en-US')} Ks`;
const AT = { x: GARAGE.x + 13.6, z: GARAGE.z - 8.9 };

export function createYears(host: MoodHost, s: DreamState, keep: () => void) {
  const { game, scene, world } = host;
  // other moods count in minutes; what is left of the year that has begun is still a year
  s.years ??= Math.max(1, Math.ceil(game.player.timeWallet - 1e-6));
  const show = () => { game.player.timeWallet = s.years!; };
  show();
  const price = () => Math.min(MOST, FIRST + s.bought * STEP);
  const save = () => { show(); keep(); host.persist(); };
  const flash = (n: number) => host.pop(`⌛ ${n > 0 ? '+' : '−'}${myNum(Math.abs(n))} နှစ်`);

  const years = (n: number) => `${n} year${n === 1 ? '' : 's'}`;
  const stakes: Stakes = {
    risk: (kind) => `ရှုံးရင် ⌛−${myNum(STAKE[kind])} နှစ်`,
    prize: (kind, usual) => (kind === 'dream' ? DREAM_PRIZE : HARD_PRIZE(usual)),
    enough: (kind) => s.years! >= STAKE[kind],
    say(kind, usual) {
      const n = STAKE[kind];
      if (s.years! < n) return `အသက် ${myNum(n)} နှစ် လိုတယ်။ နာရီဆိုင်မှာ ဝယ်ပါ · Needs ${years(n)}; the watch stall sells them`;
      return `နိုင်ရင် +${ks(stakes.prize(kind, usual))} · Lose: −${years(n)}`;
    },
    lose(kind) {
      const n = Math.min(s.years!, STAKE[kind]);
      s.years! -= n;
      save();
      flash(-n);
      return `⌛ အသက် −${myNum(n)} နှစ် · ${myNum(s.years!)} နှစ် ကျန်တယ် · ${years(s.years!)} left`;
    },
    help: () => (s.debt ? 0 : Math.min(STRONG, s.gift) * 0.02),
  };

  /** A year bought, and whose it is. */
  function buy(to: 'me' | 'him') {
    if (!host.pay(price(), ['အသက် ၁ နှစ်', 'One year of life'])) return null;
    s.bought++;
    let line: TalkLine | null = null;
    if (to === 'me') s.years!++;
    else if (s.debt) { s.debt = 0; line = repaid(); } else { s.gift++; line = given(s.gift); }
    save();
    host.sound.chime();
    if (to === 'me') flash(1);
    return line ?? counter(WATCHMAKER.sold);
  }
  function counter(says = WATCHMAKER.hello): TalkLine {
    const cost = price(), off = game.money < cost, note = off ? `${ks(cost)} · ငွေမလောက်သေးဘူး` : ks(cost);
    return {
      who: WATCHMAKER.name.join(' · '), my: says[0], en: says[1],
      choices: [
        { my: `ကိုယ့်အတွက် ၁ နှစ် (အခု ${myNum(s.years!)} နှစ်)`, en: 'A year for me', note, disabled: off, pick: () => buy('me') },
        s.debt
          ? { my: 'အဖိုးဆီက ချေးထားတဲ့ ၁ နှစ် ပြန်ဆပ်မယ်', en: 'Pay back Grandpa’s year', note, disabled: off, pick: () => buy('him') }
          : { my: `အဖိုးအတွက် ၁ နှစ် · ပွဲမှာ ကူမယ် (${myNum(Math.min(STRONG, s.gift))}/${myNum(STRONG)})`, en: 'A year for Grandpa: he grows stronger, and your rivals slower', note, disabled: off, pick: () => buy('him') },
        { my: 'ကြည့်ရုံပါ', en: 'Only looking', pick: () => null },
      ],
    };
  }

  // ----- The stall
  const stall = new THREE.Group();
  const mat = (color: string, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; stall.add(o); return o; };
  const wood = mat('#6e4526'), dark = mat('#3b2415'), brass = mat('#c99a3a', 0.35);
  const hands: { h: THREE.Object3D; m: THREE.Object3D; off: number }[] = [];
  {
    put(new THREE.BoxGeometry(2.3, 0.86, 0.75), wood, 0, 0.43, 0);
    put(new THREE.BoxGeometry(2.5, 0.06, 0.95), dark, 0, 0.89, 0);
    for (const x of [-1.15, 1.15]) for (const z of [-0.42, 1.1]) put(new THREE.CylinderGeometry(0.04, 0.045, 2.5, 8), dark, x, 1.25, z);
    put(new THREE.BoxGeometry(2.7, 0.05, 2.1), mat('#8c1d2b', 0.9), 0, 2.52, 0.34, 0.09);
    put(new THREE.BoxGeometry(2.3, 1.45, 0.05), wood, 0, 1.68, 1.1);
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fbf3df'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#2b1a10'; g.font = '700 17px "Noto Sans Myanmar", "Myanmar Sangam MN", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) { const a = i / 6 * Math.PI; g.fillText(myNum(i), 64 + Math.sin(a) * 47, 64 - Math.cos(a) * 47); }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.MeshStandardMaterial({ map, roughness: 0.5 });
    const clock = (x: number, y: number, z: number, r: number, i: number, turn = Math.PI) => {
      const o = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.13, 8, 28), i % 2 ? brass : dark), disc = new THREE.Mesh(new THREE.CircleGeometry(r, 28), face);
      const hand = (l: number, w: number) => { const q = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(w, l, 0.006), dark); b.position.set(0, l * 0.42, 0.012); q.add(b); o.add(q); return q; };
      o.add(rim, disc);
      hands.push({ h: hand(r * 0.55, r * 0.09), m: hand(r * 0.82, r * 0.055), off: i * 97 });
      o.position.set(x, y, z);
      o.rotation.y = turn;
      o.traverse((q) => { q.castShadow = true; });
      stall.add(o);
    };
    [[-0.82, 2, 0.17], [-0.3, 2.06, 0.13], [0.2, 1.98, 0.2], [0.8, 2.02, 0.15], [-0.6, 1.53, 0.14], [0.68, 1.5, 0.17]].forEach(([x, y, r], i) => clock(x, y, 1.06, r, i));
    [[-0.85, 0.1], [-0.52, 0.075], [0.78, 0.11]].forEach(([x, r], i) => clock(x, 0.93 + r, -0.12, r, i + 6, Math.PI + (i - 1) * 0.2));
    // the sign, over the front
    const b = document.createElement('canvas');
    b.width = 512; b.height = 96;
    const k = b.getContext('2d')!;
    k.fillStyle = '#143d36'; k.fillRect(0, 0, 512, 96); k.strokeStyle = '#e0b355'; k.lineWidth = 6; k.strokeRect(6, 6, 500, 84);
    k.fillStyle = '#ffe9b0'; k.font = '700 46px "Noto Sans Myanmar", "Myanmar Sangam MN", sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('နာရီဆိုင် ⌛', 256, 50);
    const sign = new THREE.CanvasTexture(b);
    sign.colorSpace = THREE.SRGBColorSpace;
    const board = put(new THREE.PlaneGeometry(1.9, 0.36), new THREE.MeshStandardMaterial({ map: sign, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0.25 }), 0, 2.28, -0.5);
    board.rotation.y = Math.PI;
  }
  const y = world.surface(AT.x, AT.z);
  stall.position.set(AT.x, y, AT.z);
  scene.add(stall);
  const keeper = new Avatar({ outfit: 'longyi', old: true, shirt: '#f0ead8', longyi: '#27455c', jacket: '#6d2f34' });
  keeper.who = WATCHMAKER.name[0];
  keeper.root.position.set(AT.x + 0.1, y, AT.z + 0.68);
  scene.add(keeper.root);
  // nobody walks or drives through it
  const open = world.walkable;
  world.walkable = (x, z, ...more) => !(Math.abs(x - AT.x) < 1.45 && z > AT.z - 0.7 && z < AT.z + 1.4) && open(x, z, ...more);

  const thing: MoodThing = {
    id: 'watch-stall', r: 1.2,
    pos: () => new THREE.Vector3(AT.x, y + 1.2, AT.z - 0.1),
    name: () => 'နာရီဆိုင် · The watch stall',
    state: () => `⌛ ၁ နှစ် = ${ks(price())}`,
    menu: () => [{ my: 'အသက်နှစ် ဝယ်မယ်', en: 'Buy years of life', ok: true, go: () => host.walkTo('နာရီဆိုင်ဆီ / To the watch stall', front, 0.7, () => { keeper.react('bow', 1.6); host.say(counter()); }) }],
  };
  const front = { x: AT.x, z: AT.z - 1.5 };

  return {
    stakes, thing, front, price, counter,
    /** Grandpa steps in when there is nothing left; true when he has something to say. */
    lend(): boolean {
      if (s.years! > 0 || s.debt) return false;
      host.say(lent(() => { s.years = 1; s.debt = 1; save(); flash(1); host.sound.chime(); }));
      return true;
    },
    update(dt: number) {
      show();
      const d = Math.hypot(host.p.x - AT.x, host.p.z - AT.z);
      stall.visible = keeper.root.visible = d < 130;
      if (d > 60) return;
      keeper.root.rotation.y = d < 7 ? Math.atan2(-(host.p.x - keeper.root.position.x), -(host.p.z - keeper.root.position.z)) : 0;
      keeper.update(dt, 0, 0, false);
      // no two of them agree
      for (const c of hands) { const t = game.minutes + c.off; c.m.rotation.z = -t / 60 * Math.PI * 2; c.h.rotation.z = -t / 720 * Math.PI * 2; c.m.updateMatrixWorld(); c.h.updateMatrixWorld(); }
    },
  };
}
