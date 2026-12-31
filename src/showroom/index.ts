import * as THREE from 'three';
import type { Driving } from '../drive';
import { Ride } from '../drive/ride';
import { loadCar, type Style } from '../drive/cars';
import { DELIVERY, inShowroom, SELLER, SHOWROOM, STANDS, TURNTABLE } from '../mandalay/showroom';
import { Avatar } from '../thazin/avatar';
import type { P2 } from '../trip/layout';
import type { TripWorld } from '../trip/world';
import { Salon } from './panel';
import { STOCK, type T2 } from './stock';

// Buying a car: four stand on the floor of Thiha Motors, and whichever one is
// being thought about turns on the turntable. Paid for, it is brought round to
// the forecourt and is the player's own from then on (src/drive keeps it).

export interface ShowroomHost {
  scene: THREE.Scene;
  world: TripWorld;
  drive: Driving;
  p: { x: number; y: number; z: number; heading: number };
  money(): number;
  pay(n: number, what: T2): boolean;
  toast(text: T2, good?: boolean): void;
  hour(): number;
  /** The streets are empty: nobody is selling anything. */
  quiet(): boolean;
  walkTo(label: string, at: P2, reach: number, then: () => void): void;
  /** Writes the whole game down now. */
  persist(): void;
}
interface Thing { id: string; r: number; pos(): THREE.Vector3 | null; name(): string; state(): string; menu(): { my: string; en: string; ok: boolean; reason?: string; go?: () => void }[]; }

const HOURS = [7, 21];
const ON_SHOW: [Style, string][] = [['muscle', '#c8551a'], ['offroad', '#1f5a3a'], ['sport', '#e0a812'], ['luxsuv', '#17191c']];
/** Its cars are there while the player is this near, m. */
const NEAR = 60;

export function createShowroom(host: ShowroomHost) {
  const { scene, world, drive, p } = host;
  const floor = world.surface(SHOWROOM.x, SHOWROOM.z);
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const salon = new Salon(host.money);
  const table = new THREE.Group();
  table.position.set(TURNTABLE.x, floor, TURNTABLE.z);
  {
    const steel = new THREE.MeshStandardMaterial({ color: '#4a4743', roughness: 0.4, metalness: 0.3, emissive: '#3a342c', emissiveIntensity: 0.5 });
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(TURNTABLE.r, TURNTABLE.r, TURNTABLE.high, 64), [steel, new THREE.MeshStandardMaterial({ color: '#8f9499', roughness: 0.3, metalness: 0.5 }), steel]);
    rim.position.y = TURNTABLE.high / 2;
    rim.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(TURNTABLE.r - 0.04, 0.022, 6, 96).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe9c4' }));
    ring.position.y = TURNTABLE.high;
    table.add(rim, ring);
  }
  root.add(table);

  let cars: Ride[] | null = null;
  /** The one on the turntable. */
  let star: Ride | null = null;
  let turn = 0.6;
  let look = 0;
  /** A soft shade under each car: the lamps overhead cast no shadows of their own. */
  const shade = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: '#000000', alphaMap: (() => {
    const e = document.createElement('canvas');
    e.width = 64;
    e.height = 128;
    const c = e.getContext('2d')!;
    c.fillStyle = '#000';
    c.fillRect(0, 0, 64, 128);
    c.filter = 'blur(7px)';
    c.fillStyle = '#b0b0b0';
    c.fillRect(13, 13, 38, 102);
    return new THREE.CanvasTexture(e);
  })() });
  function car(style: Style, colour: string, x: number, y: number, z: number, h: number, parent: THREE.Object3D) {
    const r = new Ride(`show-${style}`, 'car', colour, ['', ''], true, x, z, h, style);
    r.y = y;
    r.pose(0);
    r.polish();
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade);
    s.position.y = 0.015;
    s.scale.set(r.shape.width * 1.45, 1, r.shape.length * 1.2);
    s.name = 'shade';
    r.root.add(s);
    parent.add(r.root);
    return r;
  }
  function stock() {
    cars = STANDS.map((s, i) => car(ON_SHOW[i][0], ON_SHOW[i][1], s.x, floor, s.z, s.h, root));
    star = car('convertible', '#a8181c', 0, TURNTABLE.high, 0, 0, table);
  }
  /** Puts what is being looked at on the turntable. */
  function show() {
    if (!star) return;
    if (star.style !== salon.model.style) {
      star.dress(salon.model.style);
      const s = star.root.getObjectByName('shade')!;
      s.scale.set(star.shape.width * 1.45, 1, star.shape.length * 1.2);
      star.seen(0);
      // and the ones beside it in the list, so that going on to them takes no wait
      const i = STOCK.indexOf(salon.model);
      if (STOCK[i + 1]) loadCar(STOCK[i + 1].style);
    }
    star.respray(salon.colour);
    star.polish();
  }
  salon.onPick = show;
  salon.onBuy = () => {
    const m = salon.model;
    if (!host.pay(m.price, m.name)) return;
    // the first bay with nothing in it; the drive finds room beside it if all are taken
    const free = DELIVERY.find((d) => !drive.blocks(d.x, d.z, 1.6)) ?? DELIVERY[0];
    drive.give({ id: `car-${m.style}-${Date.now().toString(36)}`, kind: 'car', style: m.style, color: salon.colour, name: m.name, at: free });
    host.persist();
    salon.close();
    host.toast(['ကားအသစ် ရပြီ! ပြခန်းရှေ့မှာ ရပ်ပေးထားတယ်။ နှိပ်ပြီး မောင်းလို့ရပြီ', 'It’s yours! Your new car is waiting out front. Click it to drive'], true);
  };

  // the cars on the floor are solid, and so is the turntable
  const open = world.walkable;
  world.walkable = (x, z, ...rest) => {
    if (inShowroom(x, z)) {
      if (Math.hypot(x - TURNTABLE.x, z - TURNTABLE.z) < TURNTABLE.r + 0.25) return false;
      for (const s of STANDS) {
        const dx = x - s.x, dz = z - s.z, c = Math.cos(s.h), n = Math.sin(s.h);
        if (Math.abs(dx * c - dz * n) < 1.2 && Math.abs(dx * n + dz * c) < 2.65) return false;
      }
    }
    return open(x, z, ...rest);
  };

  // Ma Wai Wai, who sells them
  const seller = new Avatar({ outfit: 'longyi', model: 'woman', shirt: '#f2f0ea', longyi: '#8a1f2a', hat: false, skin: '#b9835c' });
  seller.who = 'မဝေဝေ';
  seller.root.visible = false;
  scene.add(seller.root);
  let heading = SELLER.h;
  const trading = () => !host.quiet() && host.hour() >= HOURS[0] && host.hour() < HOURS[1];
  const browse = (style?: Style, colour?: string) => host.walkTo('ကားကြည့် / See the cars', { x: SELLER.x - 0.5, z: SELLER.z - 1 }, 0.9, () => {
    if (!cars) return;
    p.heading = Math.atan2(p.x - TURNTABLE.x, p.z - TURNTABLE.z);
    salon.open(style, colour);
  });
  const shut = 'မနက် ၇ နာရီကနေ ည ၉ နာရီအထိ ဖွင့်တယ် · Open from 07:00 to 21:00';
  const here = (x: number, y: number, z: number) => (root.visible && !salon.isOpen ? new THREE.Vector3(x, floor + y, z) : null);
  const things: Thing[] = [
    {
      id: 'salon-seller', r: 0.6, pos: () => (seller.root.visible ? here(SELLER.x, 1.2, SELLER.z) : null),
      name: () => 'မဝေဝေ · Ma Wai Wai', state: () => 'ကားအရောင်းဝန်ထမ်း · sells the cars here',
      menu: () => [{ my: 'ကားတွေ ကြည့်မယ်', en: 'See the cars for sale', ok: trading(), reason: shut, go: () => browse() }],
    },
    ...ON_SHOW.map(([style, colour], i): Thing => {
      const m = STOCK.find((o) => o.style === style)!;
      return {
        id: `salon-${style}`, r: 1.5, pos: () => here(STANDS[i].x, 0.8, STANDS[i].z),
        name: () => `${m.name[0]} · ${m.name[1]}`, state: () => `${m.price.toLocaleString('en-US')} Ks`,
        menu: () => [{ my: 'အသေးစိတ်ကြည့်၊ ဝယ်', en: 'Look closer, or buy', ok: trading(), reason: shut, go: () => browse(style, colour) }],
      };
    }),
    {
      id: 'salon-table', r: 1.7, pos: () => here(TURNTABLE.x, 0.9, TURNTABLE.z),
      name: () => 'လှည့်စင်ပေါ်ကကား · On the turntable', state: () => 'ကားအမျိုးအစား ၁၆ မျိုး ရွေးလို့ရ · sixteen models to choose from',
      menu: () => [{ my: 'ကားတွေ ရွေးမယ်', en: 'Choose a car', ok: trading(), reason: shut, go: () => browse() }],
    },
  ];

  // from by the window; the car is left of the middle, clear of the price card
  const pos = new THREE.Vector3(275, floor + 1.7, -94.3);
  const at = new THREE.Vector3(TURNTABLE.x - 1.6, floor + 0.5, TURNTABLE.z + 1.2);
  return {
    things, salon,
    get isOpen() { return salon.isOpen; },
    /** Looks at the turntable while a car is being chosen. */
    camera: () => (salon.isOpen ? { kind: 'still' as const, pos, at } : null),
    key(code: string) {
      if (!salon.isOpen) return false;
      if (code === 'Escape') salon.close();
      return true;
    },
    update(dt: number) {
      const d = Math.hypot(p.x - SHOWROOM.x, p.z - SHOWROOM.z);
      root.visible = d < NEAR;
      seller.root.visible = d < 60 && trading();
      if (!root.visible) return;
      if (!cars) stock();
      if (salon.isOpen && !trading()) salon.close();
      turn += dt * (salon.isOpen ? 0.32 : 0.16);
      table.rotation.y = turn;
      look -= dt;
      if (look <= 0) {
        look = 0.4;
        for (const r of cars!) { r.seen(salon.isOpen ? 12 : Math.hypot(p.x - r.body.x, p.z - r.body.z)); r.live(0.4, { wet: 0, light: 1, driven: false }); }
        star!.seen(salon.isOpen ? 5 : Math.hypot(p.x - TURNTABLE.x, p.z - TURNTABLE.z));
      }
      if (!seller.root.visible) return;
      const near = Math.hypot(p.x - SELLER.x, p.z - SELLER.z) < 5;
      const want = near ? Math.atan2(SELLER.x - p.x, SELLER.z - p.z) : SELLER.h;
      heading += Math.atan2(Math.sin(want - heading), Math.cos(want - heading)) * Math.min(1, dt * 4);
      seller.root.position.set(SELLER.x, floor, SELLER.z);
      seller.root.rotation.y = heading;
      seller.update(dt, 0, 0, false);
    },
  };
}
