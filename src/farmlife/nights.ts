import * as THREE from 'three';
import { audio } from '../audio';
import { STATIONS } from '../audio/radio';
import type { MoodHost, MoodThing } from '../mood/types';
import type { T2 } from '../living/missions';
import type { Counter } from '../shops/panel';
import { sky } from '../sky/state';
import { Avatar, type Look } from '../thazin/avatar';
import { FONT } from '../trip/world';
import { BANK_Y, F, type P2 } from '../trip/layout';
import { makePeople, type Figure } from '../trip/people';
import { myNum } from '../trip/ui';
import type { FarmState } from './state';
import { middle, NIGHT_SPOTS, STREET, TABLES, type NightStreet } from './street';

// A night out in Mandalay: singing at the karaoke lounge, a glass at the beer
// station, dancing till late, and somebody to drive you home. A good night
// makes the next day's field work go faster.

export const NIGHT = { from: 17.5, to: 3 };
export const PRICE = { song: 3000, dance: 2000, beer: 2500, lime: 1000, skewers: 2000, round: 12000, ride: 5000 };
const LEVEL = BANK_Y;
/** After this many glasses the barman says no. */
const ENOUGH = 4;
export const GATE_AT: P2 = { x: 180, z: STREET.front - 3.4 };

const who = (shirt: string, longyi: string, woman = false): Look => ({ outfit: 'longyi', shirt, longyi, hat: false, model: woman ? 'woman' : 'man' });

export function createNights(host: MoodHost, s: FarmState, street: NightStreet, o: {
  counter: Counter; keep(): void;
  /** What people at the bar are saying about prices. */
  gossip(): T2;
}) {
  const G = host.game;
  const hour = () => (G.minutes % 1440) / 60;
  const open = (h = hour()) => h >= NIGHT.from || h < NIGHT.to;
  const near = () => Math.hypot(host.p.x - middle('bar'), host.p.z + 95) < 70;

  // -------------------------------------------------------------------
  // Who is there
  interface Actor { a: Avatar; at: THREE.Vector3; heading: number; part: 'stand' | 'sit' | 'dance' | 'clap' | 'dj'; seed: number; }
  const cast: Actor[] = [];
  const stage = new THREE.Group();
  stage.position.y = LEVEL + 0.05;
  host.scene.add(stage);
  const add = (look: Look, x: number, z: number, heading: number, part: Actor['part']) => {
    const a = new Avatar(look);
    a.root.position.set(x, part === 'sit' ? 0.42 : 0, z);
    a.root.rotation.y = heading;
    a.work = part === 'sit' ? 'sit' : 'none';
    stage.add(a.root);
    cast.push({ a, at: a.root.position.clone(), heading, part, seed: cast.length * 1.7 });
    return a;
  };
  /** People are only made when the player first comes to the street. */
  function gather() {
    const k = NIGHT_SPOTS;
    add(who('#e85a9a', '#5a2348', true), k.ktvHost.x, k.ktvHost.z, 0.5, 'stand');
    add(who('#f1ede2', '#5b2f3f', true), 160, -94.4, -Math.PI / 2, 'sit');
    add(who('#3f7fb0', '#2f3f5a'), 170.6, -95.2, Math.PI / 2, 'sit');
    add(who('#f4efe2', '#26221f'), k.barman.x, k.barman.z, 0, 'stand');
    add(who('#1f1f26', '#3a2f5a'), k.dj.x, k.dj.z, 0, 'dj');
    add(who('#ffcf3f', '#7a2a4a', true), k.floor.x - 1.9, k.floor.z - 1.2, 0.6, 'dance');
    add(who('#e9e9ef', '#2f3f5a'), k.floor.x + 1.8, k.floor.z - 1, -0.7, 'dance');
    add(who('#46b59a', '#4a3a5a', true), k.floor.x + 1.5, k.floor.z + 1.7, -2.3, 'dance');
    add(who('#c8553a', '#3e4f3a'), k.floor.x - 1.7, k.floor.z + 1.8, 2.4, 'dance');
  }
  const drinkers: Figure[] = TABLES.flatMap((t, k) => [0, 1, 2, 3].filter((i) => (i * 5 + k * 3) % 7 < 5 && !(k === 1 && i > 1)).map((i) => {
    const a = i * Math.PI / 2 + k * 0.5;
    return { x: t.x + Math.cos(a) * 0.95, y: LEVEL + 0.04, z: t.z + Math.sin(a) * 0.95, heading: Math.atan2(Math.cos(a), Math.sin(a)), sit: true, woman: (i + k) % 3 === 0 };
  }));
  const crowd = makePeople([
    ...drinkers,
    { x: 188.6, y: LEVEL + 0.04, z: -92.6, heading: -Math.PI / 2 }, { x: 199.1, y: LEVEL + 0.04, z: -96, heading: Math.PI / 2, woman: true }, { x: 199, y: LEVEL + 0.04, z: -93.2, heading: Math.PI / 2 },
    { x: 176.4, y: LEVEL + 0.02, z: STREET.front - 2.1, heading: Math.PI }, { x: 187, y: LEVEL + 0.02, z: STREET.front - 2.6, heading: 2.2, woman: true }, { x: 187.9, y: LEVEL + 0.02, z: STREET.front - 2.9, heading: -2 },
  ]);
  host.scene.add(crowd);

  // music from each door
  const radios = {
    ktv: audio.radio.set({ x: middle('ktv'), y: LEVEL + 2, z: -90, station: null, level: 1.3, range: 34 }),
    bar: audio.radio.set({ x: middle('bar'), y: LEVEL + 2, z: -92, station: null, level: 0.7, range: 22 }),
    club: audio.radio.set({ x: middle('club'), y: LEVEL + 2, z: -90, station: null, level: 1.8, range: 45 }),
  };

  // -------------------------------------------------------------------
  // What the player is doing
  let act: { kind: 'sing' | 'dance'; station: number; song: T2; spun: number; good: number } | null = null;
  let drinking = 0;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.13, 10), new THREE.MeshStandardMaterial({ color: '#e8a52e', roughness: 0.25 }));
  glass.visible = false;
  host.me.hand.add(glass);

  const happy = () => { s.happy = G.minutes + 1440; };
  const ui = (text: T2, good = true) => host.toast(text, good);

  function finish(score: number, quit: boolean) {
    const a = act;
    act = null;
    host.me.work = 'none';
    if (!a || quit) { o.keep(); return; }
    const pc = Math.round(score * 100);
    if (a.kind === 'sing') {
      s.sung++;
      const best = pc > s.best;
      s.best = Math.max(s.best, pc);
      if (pc >= 55) happy();
      const tip = pc >= 85 ? 6000 : pc >= 70 ? 3000 : 0;
      if (tip) host.earn(tip, ['ပန်းကုံးစွပ်ပေးတယ်', 'Garlands from the room']);
      if (pc >= 70) host.goodwill(1);
      host.sound.chime();
      host.say({ who: 'မနှင်း · Ma Hnin', my: `“${myNum(pc)} မှတ်! ${pc >= 85 ? 'အဆိုတော်ကြီး လာနေတာကိုး!' : pc >= 55 ? 'အသံကောင်းသားပဲ။' : 'ရပါတယ်၊ ပျော်ဖို့ပဲဟာ။'}”`,
        en: `“${pc} points! ${pc >= 85 ? 'We have a star in the house!' : pc >= 55 ? 'You can really sing.' : 'Never mind. It’s only for fun.'}${best && s.sung > 1 ? ' Your best yet.' : ''}”`,
        choices: [{ my: 'နောက်တစ်ပုဒ်', en: 'Another song', pick: () => songs() }, { my: 'တော်ပြီ', en: 'That’s enough', pick: () => null }] });
    } else {
      s.danced++;
      if (pc >= 45) happy();
      if (pc >= 70) host.goodwill(1);
      ui(pc >= 70 ? [`ကကွက် ပိုင်တယ်! ${myNum(pc)} မှတ်`, `The floor is yours! ${pc} points`] : pc >= 45 ? [`ပျော်လိုက်တာ။ ${myNum(pc)} မှတ်`, `What a night. ${pc} points`] : [`ခြေထောက်နင်းမိသွားတယ်။ ${myNum(pc)} မှတ်`, `A few toes were stepped on. ${pc} points`]);
    }
    o.keep();
  }

  function sing(station: number, song: T2) {
    if (!host.pay(PRICE.song, ['သီချင်းခ', 'A song'])) return;
    host.walkTo('စင်ပေါ် / To the stage', NIGHT_SPOTS.mic, 0.35, () => {
      host.p.heading = 0; // out to the room
      act = { kind: 'sing', station, song, spun: 0, good: 0 };
      // slow songs breathe; the band does not wait
      const beat = [1.25, 0.95, 1.05, 0.9][station];
      const n = 20;
      host.ring.start({
        title: song, how: ['အသံနဲ့အညီ Space နှိပ်', 'Press Space as each line lands'],
        gap: (i) => (i >= n ? null : i === 0 ? 1.6 : beat * (i % 4 === 3 ? 1.5 : 1)), lead: 0.85, window: 0.17,
        onNote: (_, q) => { if (act) act.good += q; },
        onEnd: (r) => finish(r.score, r.quit),
      });
    });
  }

  function songs() {
    return {
      who: 'မနှင်း · Ma Hnin', my: '“ဘာသီချင်း ဆိုမလဲ။”', en: `“What will you sing? ${PRICE.song.toLocaleString('en-US')} Ks a song.”`,
      choices: [...STATIONS.map((st, i) => {
        const song = st.songs[s.sung % st.songs.length];
        return { my: song.my, en: `${song.en} (${['slow', 'lively', 'gentle', 'the full band'][i]})`, disabled: G.money < PRICE.song, pick: () => { sing(i, [song.my, song.en]); return null; } };
      }), { my: 'နောက်မှ', en: 'Not now', pick: () => null }],
    };
  }

  function dance() {
    if (!host.pay(PRICE.dance, ['ဝင်ကြေး', 'Entry to the dance floor'])) return;
    host.walkTo('ကကွက်ပေါ် / To the dance floor', NIGHT_SPOTS.floor, 0.4, () => {
      host.p.heading = Math.PI;
      act = { kind: 'dance', station: 3, song: ['', ''], spun: 0, good: 0 };
      const n = 32;
      host.ring.start({
        title: ['ကကြမယ်', 'Dance'], how: ['စည်းချက်နဲ့အညီ Space နှိပ်', 'Press Space on the beat'],
        gap: (i) => (i >= n ? null : i === 0 ? 1.4 : i < 12 ? 0.8 : i < 24 ? 0.68 : i % 2 ? 0.5 : 0.72), lead: 0.62, window: 0.14,
        onNote: (_, q) => { if (act) { act.good += q; if (q === 1) act.spun += Math.PI * 2; } },
        onEnd: (r) => finish(r.score, r.quit),
      });
    });
  }

  function drink(beer: boolean) {
    drinking = 2.6;
    (glass.material as THREE.MeshStandardMaterial).color.set(beer ? '#e8a52e' : '#cfe3a0');
    if (beer) s.drunk = Math.min(6, s.drunk + 1);
    o.keep();
  }

  /** Back to the front gate at home, however late it is. */
  function rideHome() {
    if (!host.pay(PRICE.ride, ['ကားခ', 'A ride home'])) return;
    host.behindFade(() => {
      G.minutes += 50;
      const at = host.clear(F(-3.4, -2.2));
      host.setPose(at.x, at.z, -Math.PI / 2);
      host.persist();
      ui(['အိမ်ပြန်ရောက်ပြီ', 'Home, safe and sound']);
    });
  }

  let said: T2 = ['ဘာသောက်မလဲ။ အမြည်းလည်း ပူပူလေး ရှိတယ်။', 'What are you having? The skewers are just off the coals.'];
  function bar() {
    const buy = (pic: string, my: string, en: string, price: number, note: T2, then: () => void) => ({
      pic, my, en, price: `${price.toLocaleString('en-US')} Ks`, note, buttons: [{ label: ['ဝယ်', 'Buy'] as T2, off: G.money < price, go: () => { if (host.pay(price, [my, en])) { then(); bar(); } } }],
    });
    o.counter.show({
      shop: ['ကျုံးဘေး ဘီယာဆိုင်', 'Moatside Beer Station'], keeper: ['ကိုဖြိုး', 'Ko Phyo'], says: said, money: `${G.money.toLocaleString('en-US')} Ks`,
      cards: [
        s.drunk >= ENOUGH
          ? { pic: 'beer', my: 'စည်ဘီယာ', en: 'Draught beer', price: '—', note: ['တော်လောက်ပြီ', 'You have had enough'], buttons: [] }
          : buy('beer', 'စည်ဘီယာ', 'Draught beer', PRICE.beer, ['အေးစိမ့်နေ', 'Ice cold'], () => { drink(true); happy(); said = s.drunk >= ENOUGH ? ['တော်ပြီနော်။ ကားတော့ မမောင်းနဲ့၊ ကျွန်တော် ကားခေါ်ပေးမယ်။', 'That’s your last. No driving now. I’ll call you a car.'] : ['ချီးယားစ်!', 'Cheers!']; }),
        buy('lime', 'သံပရာဆိုဒါ', 'Lime soda', PRICE.lime, ['အရက်မပါ', 'No alcohol'], () => { drink(false); s.drunk = Math.max(0, s.drunk - 0.5); said = ['လန်းသွားမယ်။', 'That will clear your head.']; }),
        buy('skewers', 'အကင်', 'Grilled skewers', PRICE.skewers, ['ဗိုက်ဖြည့်ပေး', 'Lines the stomach'], () => { drinking = 2.6; s.drunk = Math.max(0, s.drunk - 1); happy(); o.keep(); said = ['ငရုတ်ဆီလေးနဲ့ တို့စား။', 'Dip it in the chilli oil.']; }),
        buy('round', 'အားလုံးကို တိုက်မယ်', 'A round for everyone', PRICE.round, ['စေတနာ +၃', 'Goodwill +3'], () => { host.goodwill(3); happy(); host.sound.chime(); said = ['ဒီည သူရဲကောင်းက ခင်ဗျားပဲ!', 'Tonight you are everybody’s hero!']; }),
      ],
      asks: [
        { label: ['ဘာသတင်းထူးလဲ', 'What’s the talk?'], go: () => { said = o.gossip(); bar(); } },
        { label: ['အိမ်ပြန်ကားခေါ်', `A ride home · ${PRICE.ride.toLocaleString('en-US')} Ks`], go: () => { o.counter.close(); rideHome(); } },
      ],
    });
  }

  const waitFor = (): ReturnType<MoodThing['menu']> => [{ my: 'ဖွင့်ချိန်ထိ စောင့်', en: 'Wait until they open (17:30)', ok: true, go: () => host.pass(Math.max(1, NIGHT.from * 60 - G.minutes % 1440)) }];
  const hours = () => (open() ? 'ဖွင့်ထား · open till 03:00' : 'ည ၅:၃၀ မှ ဖွင့် · opens 17:30');
  const v = (p: P2, up: number) => new THREE.Vector3(p.x, LEVEL + up, p.z);
  const at = { ktv: v(NIGHT_SPOTS.ktvHost, 1), bar: v(NIGHT_SPOTS.bar, 1), floor: v(NIGHT_SPOTS.floor, 0.8), gate: v({ x: 200.9, z: STREET.front - 2.4 }, 1) };
  const things: MoodThing[] = [
    { id: 'ktv', r: 0.9, pos: () => (near() && !act ? at.ktv : null), name: () => 'ရွှေနားတော် KTV · Golden Voice Karaoke', state: () => `${hours()}${s.best ? ` · စံချိန် ${myNum(s.best)} · best ${s.best}` : ''}`,
      menu: () => (open() ? [
        { my: 'သီချင်းဆို', en: `Sing (${PRICE.song.toLocaleString('en-US')} Ks)`, ok: G.money >= PRICE.song, reason: 'ငွေမလောက် · Not enough kyat', go: () => host.say(songs()) },
      ] : waitFor()) },
    { id: 'beer', r: 1.2, pos: () => (near() && !act ? at.bar : null), name: () => 'ကျုံးဘေး ဘီယာဆိုင် · Moatside Beer Station', state: hours,
      menu: () => (open() ? [
        { my: 'ကောင်တာမှာ မှာမယ်', en: 'Order at the counter', ok: true, go: () => host.walkTo('ကောင်တာဆီ / To the counter', { x: NIGHT_SPOTS.bar.x, z: NIGHT_SPOTS.bar.z - 0.6 }, 0.6, () => { host.p.heading = Math.PI; bar(); }) },
      ] : waitFor()) },
    { id: 'dance', r: 2.6, pos: () => (near() && !act ? at.floor : null), name: () => 'ည ၁၂ နာရီ · Midnight Dance Hall', state: hours,
      menu: () => (open() ? [{ my: 'ကမယ်', en: `Dance (${PRICE.dance.toLocaleString('en-US')} Ks)`, ok: G.money >= PRICE.dance, reason: 'ငွေမလောက် · Not enough kyat', go: dance }] : waitFor()) },
    { id: 'nightcar', r: 0.9, pos: () => (near() && !act ? at.gate : null), name: () => 'အိမ်ပြန်ကား · Night car', state: () => 'ရွာအထိ ပို့ · all the way to the village',
      menu: () => [{ my: 'ရွာပြန်မယ်', en: `Ride home to Thazin (${PRICE.ride.toLocaleString('en-US')} Ks)`, ok: G.money >= PRICE.ride, reason: 'ငွေမလောက် · Not enough kyat', go: rideHome }] },
  ];

  // -------------------------------------------------------------------
  // The karaoke screen
  const c = street.screen.getContext('2d')!;
  let shown = '';
  function screen(time: number) {
    const k = act?.kind === 'sing' ? `${host.ring.index}` : open() ? 'idle' : 'off';
    if (k === shown) return;
    shown = k;
    const W = 768, H = 432;
    const g = c.createLinearGradient(0, 0, W, H);
    if (k === 'off') { g.addColorStop(0, '#0a0a10'); g.addColorStop(1, '#101018'); } else {
      const hue = act ? (host.ring.index * 23) % 360 : 300;
      g.addColorStop(0, `hsl(${hue} 60% 22%)`);
      g.addColorStop(1, `hsl(${(hue + 70) % 360} 65% 38%)`);
    }
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    if (k !== 'off') {
      c.textAlign = 'center';
      c.fillStyle = '#ffffff';
      c.font = `700 54px ${FONT}`;
      c.fillText(act?.kind === 'sing' ? act.song[0] : 'ရွှေနားတော် KTV', W / 2, 150);
      c.font = `500 34px ${FONT}`;
      c.fillText(act?.kind === 'sing' ? act.song[1] : 'Pick a song and step up', W / 2, 215);
      // notes, filling with colour as the song goes on
      for (let i = 0; i < 20; i++) {
        c.fillStyle = act && i < host.ring.index ? '#ffe35a' : '#ffffff55';
        c.fillRect(74 + i * 31, 330 - Math.abs(Math.sin(i * 1.9)) * 60, 22, 14);
      }
    }
    void time;
    street.screenMap.needsUpdate = true;
  }

  return {
    things, open,
    get acting() { return !!act; },
    /** Radians the world rolls after a few glasses. */
    get sway() { return s.drunk > 1 ? Math.sin(performance.now() / 1100) * 0.018 * Math.min(4, s.drunk) : 0; },
    get pose(): Avatar['work'] | null {
      if (act?.kind === 'sing') return 'hand';
      if (act) return ['hand', 'push', 'hand', 'none'][Math.floor(host.ring.index / 2) % 4] as Avatar['work'];
      return drinking > 0 ? 'eat' : null;
    },
    update(dt: number, time: number) {
      s.drunk = Math.max(0, s.drunk - dt / 75);
      if (drinking > 0) { drinking -= dt; if (drinking <= 0) host.me.work = 'none'; }
      glass.visible = drinking > 0;
      const on = open(), close = near();
      radios.ktv.station = act?.kind === 'sing' ? act.station : on ? 0 : null;
      radios.bar.station = on ? 2 : null;
      radios.club.station = on ? 3 : null;
      crowd.visible = on && close;
      stage.visible = on && close;
      if (!close) return;
      if (on && !cast.length) gather();
      street.light(sky.lamps, time, on ? Math.max(0.35, sky.lamps) : 0);
      screen(time);
      if (act?.kind === 'dance') {
        // turns on the beat, a whole spin for a perfect step
        const spin = act.spun * Math.min(1, dt * 5);
        act.spun -= spin;
        host.p.heading += spin + Math.sin(time * 7.8) * 0.03;
      }
      if (!stage.visible) return;
      for (const b of cast) {
        const beat = time * 7.8 + b.seed;
        let speed = 0;
        if (b.part === 'dance') {
          const cheering = act?.kind === 'dance';
          b.a.work = (['hand', 'push', 'none', 'hand'] as const)[Math.floor(time / 1.1 + b.seed) % 4];
          b.a.root.position.set(b.at.x + Math.sin(beat / 4) * 0.22, Math.abs(Math.sin(beat / 2)) * (cheering ? 0.09 : 0.05), b.at.z + Math.cos(beat / 5) * 0.18);
          b.a.root.rotation.y = b.heading + Math.sin(beat / 4) * 0.6;
          speed = 1.2;
        } else if (b.part === 'dj') {
          b.a.work = Math.sin(time * 0.8) > 0.4 ? 'hand' : 'push';
          b.a.root.position.y = Math.abs(Math.sin(beat / 2)) * 0.03;
        } else if (b.part === 'stand') {
          const dx = host.p.x - b.at.x, dz = host.p.z - b.at.z;
          const want = Math.hypot(dx, dz) < 6 ? Math.atan2(-dx, -dz) : b.heading;
          b.a.root.rotation.y += Math.atan2(Math.sin(want - b.a.root.rotation.y), Math.cos(want - b.a.root.rotation.y)) * Math.min(1, dt * 3);
          b.a.work = act?.kind === 'sing' && Math.sin(beat) > 0 ? 'hand' : 'none';
        }
        b.a.update(dt, speed * dt, speed, false);
      }
    },
    /** For automated checks. */
    debug: { sing, dance, bar, rideHome, drink },
  };
}
export type Nights = ReturnType<typeof createNights>;
