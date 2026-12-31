import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bareMaterial } from '../sky/bare';
import { sky } from '../sky/state';
import { painted } from '../mandalay/kit';
import type { TripWorld } from '../trip/world';
import { signBoard } from '../trip/world';
import { makePeople, type Figure } from '../trip/people';
import { plantTrees } from '../trip/trees';
import { BENDS, FAIR, HALF, LAP, MUD, placeAt } from './track';

// The festival field as it is seen: ropes and flags along the track, the arch
// over the line, the pandal with its loudspeakers, a wheel that turns, stalls,
// wet patches, straw at the bends, and the whole village come to watch.

const FLAGS = ['#d8452e', '#f2c230', '#2f9a5f', '#2f6ac0', '#f4efe2', '#d86a9a'];

export function createGround(scene: THREE.Object3D, world: TripWorld) {
  const root = new THREE.Group();
  scene.add(root);
  const { wood, darkWood, bamboo } = world.materials;
  const y = (x: number, z: number) => world.surface(x, z);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  const mat = (color: string, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
  const add = (g: THREE.BufferGeometry, k: THREE.Material, to: THREE.Object3D, x = 0, h = 0, z = 0) => { const o = new THREE.Mesh(g, k); o.position.set(x, h, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  const at = (p: { x: number; z: number; h?: number }) => { const g = new THREE.Group(); g.position.set(p.x, y(p.x, p.z), p.z); g.rotation.y = p.h ?? 0; root.add(g); return g; };

  // ----- Bamboo posts, two ropes and a string of flags on both sides. The way in stays open.
  const open = (s: number, e: number) => (e > 0 && s > 6 && s < 34) || (e < 0 && s > LAP - 48 && s < LAP - 36);
  const posts: THREE.Vector3[] = [], ropes: THREE.BufferGeometry[] = [], cloths: THREE.Matrix4[] = [];
  for (const e of [-1, 1]) {
    let last: THREE.Vector3 | null = null;
    const n = Math.round(LAP / 4.5);
    for (let i = 0; i <= n; i++) {
      const s = i * LAP / n;
      if (open(s, e)) { last = null; continue; }
      const p = placeAt(s, e * (HALF + 2.2));
      const here = new THREE.Vector3(p.x, y(p.x, p.z), p.z);
      if (i < n || !last) posts.push(here);
      if (last) {
        const a = last, d = here.distanceTo(a);
        for (const h of [0.55, 1]) ropes.push(new THREE.CylinderGeometry(0.014, 0.014, d, 4).rotateX(Math.PI / 2).applyMatrix4(new THREE.Matrix4().compose(a.clone().lerp(here, 0.5).add(new THREE.Vector3(0, h, 0)), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), here.clone().sub(a).normalize()), one)));
        for (let k = 0; k < 6; k++) {
          const t = (k + 0.5) / 6;
          q.setFromAxisAngle(up, Math.atan2(-(here.z - a.z), here.x - a.x));
          cloths.push(new THREE.Matrix4().compose(v.copy(a).lerp(here, t).add(new THREE.Vector3(0, 1.72 - Math.sin(t * Math.PI) * 0.16, 0)), q, one));
        }
      }
      last = here;
    }
  }
  const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.045, 1.8, 6).translate(0, 0.9, 0), bamboo, posts.length);
  posts.forEach((p, i) => post.setMatrixAt(i, m.makeTranslation(p)));
  post.castShadow = true;
  const pennant = new THREE.BufferGeometry();
  pennant.setAttribute('position', new THREE.Float32BufferAttribute([-0.16, 0, 0, 0.16, 0, 0, 0, -0.34, 0], 3));
  pennant.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  const flags = new THREE.InstancedMesh(pennant, mat('#ffffff'), cloths.length);
  cloths.forEach((c, i) => { flags.setMatrixAt(i, c); flags.setColorAt(i, new THREE.Color(FLAGS[i % FLAGS.length])); });
  root.add(post, flags, new THREE.Mesh(mergeGeometries(ropes)!, mat('#b79a62')));

  // ----- Straw on the outside of the sharp bends
  const straw: THREE.Matrix4[] = [];
  for (const b of BENDS) for (let i = 0; i < 9; i++) {
    const p = placeAt(b.s + i * 3.2, (b.left ? 1 : -1) * (HALF + 1.55));
    straw.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, y(p.x, p.z) + 0.42, p.z), new THREE.Quaternion().setFromAxisAngle(up, p.h), one));
  }
  const bales = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.45, 1.5, 14).rotateX(Math.PI / 2), mat('#cfae5c', 1), straw.length);
  straw.forEach((s, i) => bales.setMatrixAt(i, s));
  bales.castShadow = bales.receiveShadow = true;
  root.add(bales);

  // ----- Wet patches, lying on the ground
  const wet = bareMaterial({ color: '#5b4028', roughness: 0.78, transparent: true, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false });
  for (const p of MUD) {
    const pos: number[] = [], idx: number[] = [];
    const rings = 5, seg = 34;
    for (let r = 0; r <= rings; r++) for (let k = 0; k < seg; k++) {
      const a = k / seg * Math.PI * 2, wob = 1 + Math.sin(a * 3 + p.s0) * 0.08 + Math.sin(a * 5) * 0.05, d = r / rings * wob;
      const c = placeAt((p.s0 + p.s1) / 2 + Math.cos(a) * d * (p.s1 - p.s0) / 2, (p.lo + p.hi) / 2 + Math.sin(a) * d * (p.hi - p.lo) / 2);
      pos.push(c.x, y(c.x, c.z) + 0.05, c.z);
      if (r < rings) { const i = r * seg + k, j = r * seg + (k + 1) % seg; idx.push(i, i + seg, j, j, i + seg, j + seg); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // whichever way round it was laid, it faces up
    if (g.attributes.normal.getY(seg) < 0) { idx.reverse(); g.setIndex(idx); g.computeVertexNormals(); }
    const o = new THREE.Mesh(g, wet);
    o.receiveShadow = true;
    root.add(o);
  }

  // ----- Under snow the track shows as a trodden, slushy band
  const slush = bareMaterial({ color: '#8d7f72', roughness: 0.95, vertexColors: true, transparent: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
  const band = new THREE.Mesh(new THREE.BufferGeometry(), slush);
  {
    const pos: number[] = [], tint: number[] = [], idx: number[] = [];
    const n = Math.round(LAP / 2), across = [-1.08, -0.8, -0.35, 0.05, 0.4, 0.8, 1.08];
    for (let i = 0; i <= n; i++) across.forEach((e, j) => {
      const p = placeAt(i * LAP / n, e * HALF);
      pos.push(p.x, y(p.x, p.z) + 0.04, p.z);
      tint.push(1, 1, 1, Math.abs(e) > 1 ? 0 : 0.6 + 0.4 * Math.sin(i * 0.9 + j * 2.1) * Math.sin(i * 0.31 + j));
      if (i < n && j < across.length - 1) { const a = i * across.length + j, b = a + across.length; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    });
    band.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    band.geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 4));
    band.geometry.setIndex(idx);
    band.geometry.computeVertexNormals();
    band.receiveShadow = true;
    root.add(band);
  }

  // ----- The arch, and the line across the track
  {
    const p = placeAt(0), g = at(p), wide = HALF + 1.9;
    const cloth = painted(1024, 128, (c) => {
      c.fillStyle = '#a3261b';
      c.fillRect(0, 0, 1024, 128);
      c.strokeStyle = '#f4cf6a';
      c.lineWidth = 8;
      c.strokeRect(8, 8, 1008, 112);
      c.fillStyle = '#ffe9b0';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '700 58px "Myanmar Sangam MN", "Noto Sans Myanmar", sans-serif';
      c.fillText('သဇင်ရွာ နွားလှည်းပြိုင်ပွဲ', 512, 50);
      c.font = '600 28px system-ui, sans-serif';
      c.fillText('THAZIN BULLOCK CART RACE', 512, 101);
    }, false);
    for (const e of [-1, 1]) add(new THREE.CylinderGeometry(0.1, 0.13, 5.6, 8), bamboo, g, e * wide, 2.8, 0);
    const face = new THREE.MeshStandardMaterial({ map: cloth, roughness: 0.85 });
    for (const e of [0, Math.PI]) { const s = add(new THREE.PlaneGeometry(wide * 2, 1.7), face, g, 0, 4.75, e ? -0.03 : 0.03); s.rotation.y = e; }
    const cheque = painted(512, 48, (c) => { for (let i = 0; i < 32; i++) for (let j = 0; j < 3; j++) { c.fillStyle = (i + j) % 2 ? '#efeadc' : '#26211b'; c.fillRect(i * 16, j * 16, 16, 16); } }, false);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 1.1, 8, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: cheque, roughness: 1, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
    line.receiveShadow = true;
    line.position.y = 0.06;
    // it lies on the slope of the ground
    const l = placeAt(0, -HALF), r = placeAt(0, HALF);
    line.rotation.z = Math.atan2(y(r.x, r.z) - y(l.x, l.z), HALF * 2);
    g.add(line);
  }

  // ----- The pandal: a platform with a tiered roof of painted cloth, and loudspeaker horns
  {
    const g = new THREE.Group();
    g.position.set(FAIR.stage.x - 3.4, y(FAIR.stage.x - 3.4, FAIR.stage.z), FAIR.stage.z);
    g.rotation.y = Math.PI / 2; // its front is +z, turned to the track
    root.add(g);
    add(new THREE.BoxGeometry(7.6, 0.8, 4.6), darkWood, g, 0, 0.4, 0);
    add(new THREE.BoxGeometry(7.7, 0.06, 4.7), wood, g, 0, 0.83, 0);
    const red = mat('#b8322a'), gold = mat('#e8bd4c', 0.6);
    for (const x of [-3.6, 3.6]) for (const z of [-2.1, 2.1]) add(new THREE.CylinderGeometry(0.08, 0.08, 3.4, 8), gold, g, x, 2.5, z);
    add(new THREE.PlaneGeometry(7.2, 3.2), mat('#7a2440'), g, 0, 2.45, -2.1);
    for (const [w, h] of [[8.4, 4.2], [6.2, 4.95], [4, 5.7]]) {
      add(new THREE.CylinderGeometry(w * 0.4, w * 0.7, 0.75, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.62), red, g, 0, h + 0.2, 0);
      add(new THREE.BoxGeometry(w * 1.01, 0.14, w * 0.63), gold, g, 0, h - 0.17, 0);
    }
    add(new THREE.ConeGeometry(0.22, 1.5, 8), gold, g, 0, 6.9, 0);
    const board = signBoard('ရွာပွဲတော်', 'Village Festival', '#1f4a5a', '#ffe9b0', 3.6, 0.95);
    board.position.set(0, 3.55, 2.2);
    g.add(board);
    const horn = new THREE.CylinderGeometry(0.34, 0.06, 0.6, 14, 1, true).rotateX(Math.PI / 2);
    const steel = mat('#8e979b', 0.45);
    for (const e of [-1, 1]) { const o = add(horn, steel, g, e * 3.6, 4.05, 2.5); o.rotation.y = e * 0.5; }
    // the drummers' long drums
    const skin = mat('#e8dcc0');
    for (const x of [-2.2, -1.1, 1.3]) { add(new THREE.CylinderGeometry(0.2, 0.15, 0.95, 12).rotateZ(Math.PI / 2), red, g, x, 1.35, 0.5); add(new THREE.CylinderGeometry(0.205, 0.205, 0.05, 12).rotateZ(Math.PI / 2), skin, g, x + 0.48, 1.35, 0.5); }
  }

  // ----- The wheel, turned by the boys who climb it
  const wheel = new THREE.Group();
  const seats: THREE.Group[] = [];
  {
    const g = at(FAIR.wheel);
    const R = 3.4, hub = 4.3;
    const parts: THREE.BufferGeometry[] = [];
    const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number) => parts.push(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6).applyMatrix4(new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), new THREE.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()), one)));
    const p3 = (x: number, h: number, z: number) => new THREE.Vector3(x, h, z);
    for (const x of [-0.8, 0.8]) for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, b = a + Math.PI / 4;
      bar(p3(x, 0, 0), p3(x, Math.cos(a) * R, Math.sin(a) * R), 0.05);
      bar(p3(x, Math.cos(a) * R, Math.sin(a) * R), p3(x, Math.cos(b) * R, Math.sin(b) * R), 0.045);
      if (x > 0) bar(p3(-0.8, Math.cos(a) * R, Math.sin(a) * R), p3(0.8, Math.cos(a) * R, Math.sin(a) * R), 0.03);
    }
    add(mergeGeometries(parts)!, mat('#d9882e', 0.7), wheel);
    wheel.position.y = hub;
    for (const x of [-1.05, 1.05]) for (const e of [-1, 1]) { const o = add(new THREE.CylinderGeometry(0.08, 0.1, hub + 0.5, 8), darkWood, g, x, hub / 2, e * 0.95); o.rotation.x = -e * 0.42; }
    add(new THREE.CylinderGeometry(0.09, 0.09, 2.5, 10).rotateZ(Math.PI / 2), darkWood, g, 0, hub, 0);
    for (let k = 0; k < 8; k++) {
      const seat = new THREE.Group();
      seat.position.set(0, Math.cos(k * Math.PI / 4) * R, Math.sin(k * Math.PI / 4) * R);
      const c = mat(FLAGS[k % FLAGS.length], 0.7);
      add(new THREE.BoxGeometry(1.1, 0.07, 0.6), c, seat, 0, -0.95, 0);
      add(new THREE.BoxGeometry(1.1, 0.5, 0.06), c, seat, 0, -0.7, 0.3);
      for (const x of [-0.55, 0.55]) add(new THREE.CylinderGeometry(0.02, 0.02, 0.95, 5), c, seat, x, -0.47, 0);
      seats.push(seat);
      wheel.add(seat);
    }
    g.add(wheel);
  }

  // ----- Stalls: fritters, toys, sugar cane
  FAIR.stalls.forEach((s, i) => {
    const g = at({ ...s, h: -Math.PI / 2 });
    add(new THREE.BoxGeometry(3, 0.85, 1), wood, g, 0, 0.42, 0);
    for (const x of [-1.55, 1.55]) for (const z of [-0.8, 0.8]) add(new THREE.CylinderGeometry(0.04, 0.05, 2.5, 6), bamboo, g, x, 1.25, z);
    const top = add(new THREE.BoxGeometry(3.7, 0.06, 2.4), mat(['#d8452e', '#2f6ac0', '#2f9a5f'][i]), g, 0, 2.5, 0);
    top.rotation.x = 0.12;
    const board = signBoard(['အကြော်စုံ', 'ကလေးကစားစရာ', 'ကြံရည်'][i], ['Hot fritters', 'Toys', 'Sugar cane juice'][i], '#5b3a1e', '#ffe9b0', 2.2, 0.6);
    board.position.set(0, 2.05, -1.02);
    board.rotation.y = Math.PI;
    g.add(board);
    const goods = new THREE.InstancedMesh(new THREE.SphereGeometry(i === 1 ? 0.13 : 0.075, 8, 6), mat('#ffffff', 0.6), 26);
    for (let k = 0; k < 26; k++) {
      goods.setMatrixAt(k, m.makeTranslation(-1.3 + (k % 13) * 0.21, i === 1 ? 1.75 + (k * 7 % 5) * 0.09 : 0.94, (k < 13 ? -0.2 : 0.16)));
      goods.setColorAt(k, new THREE.Color(i === 1 ? FLAGS[k % FLAGS.length] : i ? '#a9c05a' : '#c98a35'));
    }
    g.add(goods);
  });
  plantTrees(root, 'rain', FAIR.tree.map((t, i) => new THREE.Matrix4().compose(new THREE.Vector3(t.x, y(t.x, t.z) - 0.1, t.z), new THREE.Quaternion().setFromAxisAngle(up, i * 1.7), new THREE.Vector3(t.r * 1.05, t.r, t.r * 1.05))));

  // ----- Everybody else
  const figures: Figure[] = [];
  let seed = 7;
  const chance = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const watch = (from: number, to: number, e: number, gap: number) => {
    for (let s = from; s < to; s += gap * (0.6 + chance() * 0.8)) for (let row = 0; row < 2; row++) {
      if (chance() < (row ? 0.55 : 0.15)) continue;
      const p = placeAt(s + chance() * 0.4, e * (HALF + 2.95 + row * 0.95));
      figures.push({ x: p.x, y: y(p.x, p.z), z: p.z, heading: p.h + e * Math.PI / 2 + (chance() - 0.5) * 0.5, woman: chance() < 0.5, hat: chance() < 0.18 });
    }
  };
  // along the straight on both sides, and a few wherever there is something to see
  watch(-26, 5, -1, 1.1);
  watch(5, 52, -1, 1.5);
  watch(-26, -7, 1, 1.2);
  watch(36, 58, 1, 1.6);
  for (const b of BENDS) watch(b.s, b.s + 16, b.left ? 1 : -1, 2.2);
  for (const s of FAIR.stalls) for (let k = 0; k < 3; k++) { const x = s.x + 1.5 + chance() * 0.9, z = s.z - 1.1 + k * 1.1; figures.push({ x, y: y(x, z), z, heading: Math.PI / 2 + (chance() - 0.5) * 0.8, woman: chance() < 0.6 }); }
  for (const x of [-2.2, -1.1, 1.3]) figures.push({ x: FAIR.stage.x - 3.4 - 0.1, y: y(FAIR.stage.x - 3.4, FAIR.stage.z) + 0.86, z: FAIR.stage.z - x, heading: -Math.PI / 2, sit: false });
  const crowd = makePeople(figures);
  root.add(crowd);
  let excited = 0;
  return {
    root,
    /** The crowd is on its feet: 0 to 1. */
    cheer(k: number) { excited = Math.max(excited, k); },
    update(dt: number, time: number) {
      slush.opacity = sky.cover * 0.62;
      band.visible = sky.cover > 0.02;
      wheel.rotation.x += dt * 0.55;
      for (const s of seats) s.rotation.x = -wheel.rotation.x + Math.sin(time * 1.4 + s.position.y) * 0.08;
      excited = Math.max(0, excited - dt * 0.35);
      crowd.position.y = excited > 0 ? Math.abs(Math.sin(time * 8)) * 0.07 * excited : 0;
    },
  };
}
export type Ground = ReturnType<typeof createGround>;
