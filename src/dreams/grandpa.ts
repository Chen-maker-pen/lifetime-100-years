import * as THREE from 'three';
import type { Ride } from '../drive/ride';
import type { MoodHost } from '../mood/types';
import { FRIENDS } from '../race/friends';
import { Avatar, type Work } from '../thazin/avatar';
import type { P2 } from '../trip/layout';

// Grandpa himself, wherever he is not sitting at the tea table: walking off
// the boat with his suitcase on his head, in the side seat of the trishaw, on
// the back of the motorbike, or a few steps behind the player.

/** Where he sits on each vehicle, in its own space; the cars hide him. */
const SEAT = { moto: new THREE.Vector3(0, 0.75, 0.62), trishaw: new THREE.Vector3(0.95, 0.5, 0.06) };
const BEHIND = 1.5;
/** How far up from the ground a body sits on a block of wood. */
export const SIT = 0.33;

export function createGrandpa(host: MoodHost) {
  const { scene, world, p } = host;
  const body = new Avatar(FRIENDS.thet.look);
  body.who = FRIENDS.thet.name[0];
  body.root.visible = false;
  scene.add(body.root);

  // the suitcase, tied with string because the lock went in Bhamo
  const bag = new THREE.Group();
  const leather = new THREE.MeshStandardMaterial({ color: '#7a4a2a', roughness: 0.7 }), edge = new THREE.MeshStandardMaterial({ color: '#4a2a17', roughness: 0.6 }), string = new THREE.MeshStandardMaterial({ color: '#d8c48c', roughness: 0.95 });
  const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; bag.add(o); };
  box(0.56, 0.19, 0.36, leather, 0, 0.1);
  for (const x of [-0.27, 0.27]) for (const z of [-0.17, 0.17]) box(0.05, 0.2, 0.05, edge, x, 0.1, z);
  box(0.57, 0.2, 0.014, string, 0, 0.1, 0.05);
  box(0.014, 0.2, 0.37, string, -0.1, 0.1);
  box(0.13, 0.025, 0.03, edge, 0, 0.11, -0.2);
  scene.add(bag);
  bag.visible = false;

  const at = { x: 0, z: 0, y: 0, h: 0 };
  let ride: Ride | null = null;
  /** A way he is walking by himself, and what comes at the end of it. */
  let path: P2[] = [];
  let pace = 1.1;
  let then: (() => void) | null = null;
  let crumbs: P2[] = [];
  let following = false;
  let seated = false;
  const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.42, 14), new THREE.MeshStandardMaterial({ color: '#7b5a3a', roughness: 0.9 }));
  stool.castShadow = true;
  const seat = new THREE.Vector3();

  /** One step towards a place; true when he is there. */
  function step(to: P2, v: number, dt: number) {
    const dx = to.x - at.x, dz = to.z - at.z, d = Math.hypot(dx, dz);
    const go = Math.min(d, v * dt);
    if (d > 0.02) {
      at.x += dx / d * go;
      at.z += dz / d * go;
      const want = Math.atan2(-dx, -dz);
      at.h += Math.atan2(Math.sin(want - at.h), Math.cos(want - at.h)) * Math.min(1, dt * 7);
    }
    return { there: d < 0.12, moved: go };
  }

  return {
    body, bag,
    /** What his hands are at, on his feet. */
    does: 'none' as Work,
    get here() { return body.root.visible; },
    get at() { return at; },
    get following() { return following; },
    get riding() { return ride; },
    /** Takes him out of sight: he is at the tea table, or nowhere yet. */
    away() { this.stand(); ride = null; path = []; following = false; crumbs = []; body.root.visible = bag.visible = false; },
    place(x: number, z: number, h: number) { this.stand(); ride = null; path = []; Object.assign(at, { x, z, h, y: world.surface(x, z) }); body.root.visible = true; },
    walk(way: P2[], v: number, done: () => void) { path = [...way]; pace = v; then = done; },
    /** On a block of wood, out of doors. */
    sit(x: number, z: number, h: number) { this.place(x, z, h); following = false; seated = true; stool.position.set(x, at.y + 0.2, z); scene.add(stool); },
    stand() { seated = false; stool.removeFromParent(); },
    /** Onto a vehicle; the luggage too, if he has it with him. */
    board(r: Ride) { ride = r; path = []; body.root.visible = true; },
    /** A few steps behind the player from here on, and behind them on anything they ride. */
    follow() { this.stand(); following = true; ride = null; crumbs = []; const s = host.clear({ x: p.x + Math.sin(p.heading) * BEHIND, z: p.z + Math.cos(p.heading) * BEHIND }); Object.assign(at, { ...s, h: p.heading, y: world.surface(s.x, s.z, p.y) }); body.root.visible = true; },

    update(dt: number) {
      if (following) {
        const on = host.drive.riding;
        if (on) ride = on;
        else if (ride) { ride = null; this.follow(); }
      }
      if (ride) {
        const hidden = ride.kind === 'car';
        body.root.visible = !hidden;
        if (hidden) return;
        ride.root.updateMatrixWorld();
        body.root.position.copy(ride.root.localToWorld(seat.copy(SEAT[ride.kind as 'moto' | 'trishaw'])));
        body.root.quaternion.copy(ride.root.quaternion);
        body.work = 'sit';
        body.hold = 'none';
        body.lounging = true;
        body.update(dt, 0, 0, false);
        at.x = body.root.position.x; at.z = body.root.position.z; at.y = body.root.position.y; at.h = ride.body.h;
        if (bag.visible) { bag.position.copy(ride.root.localToWorld(seat.set(0.95, 0.5, -0.62))); bag.quaternion.copy(ride.root.quaternion); }
        return;
      }
      if (!body.root.visible) return;
      if (seated) {
        body.work = 'sit';
        body.hold = 'none';
        body.root.position.set(at.x, at.y + SIT, at.z);
        body.root.rotation.set(0, at.h, 0);
        body.update(dt, 0, 0, false);
        return;
      }
      body.work = this.does;
      body.hold = bag.visible ? 'shoulder' : 'none';
      let moved = 0;
      if (path.length) {
        const s = step(path[0], pace, dt);
        moved = s.moved;
        if (s.there) { path.shift(); if (!path.length) { const f = then; then = null; f?.(); } }
      } else if (following) {
        // in the player's own footsteps, so nothing is ever in his way
        const last = crumbs[crumbs.length - 1];
        const gap = last ? Math.hypot(last.x - p.x, last.z - p.z) : Infinity;
        // left far behind, by a bus or a night's sleep: he has his own ways
        if (Math.hypot(p.x - at.x, p.z - at.z) > 30) this.follow();
        else if (gap > 0.5) crumbs.push({ x: p.x, z: p.z });
        const off = Math.hypot(p.x - at.x, p.z - at.z);
        if (off > BEHIND && crumbs.length) {
          const s = step(crumbs[0], Math.min(6.5, 1.2 + off * 1.1), dt);
          moved = s.moved;
          if (s.there) crumbs.shift();
        } else if (off < 1.2) crumbs = crumbs.slice(-1);
      }
      at.y = world.surface(at.x, at.z, at.y + 0.3);
      body.root.position.set(at.x, at.y, at.z);
      body.root.rotation.set(0, at.h, 0);
      body.update(dt, moved, moved / Math.max(dt, 1e-3), false);
      if (bag.visible) { bag.position.set(at.x, at.y + 1.66 + body.bob * 0.5, at.z); bag.rotation.set(0, at.h, 0); }
    },
  };
}
export type Grandpa = ReturnType<typeof createGrandpa>;
