import * as THREE from 'three';
import type { MoodHost } from '../mood/types';
import type { Climb, P3 } from '../open/climbs';
import type { P2 } from '../trip/layout';
import { GROUND, type Arena } from './arena';

// What makes the ground more than four streets: cables to slide down from the
// roofs, good things to pick up, and green arrows over the stairs.

/** Hands hold on this far above the feet. */
export const GRIP = 2;
export interface Zip { from: Climb; a: P3; b: P3; /** Where one stands to take hold, and where one lands. */ start: P3; end: P3; to: Climb | null; length: number; }
export type Gift = 'shield' | 'bombs' | 'quick';
export const GIFTS: Record<Gift, { color: string; name: [string, string]; note: [string, string] }> = {
  shield: { color: '#59d6ff', name: ['အကာအကွယ်', 'Shield'], note: ['အကာအကွယ် ရပြီ! မှင်တစ်ချက် ထိလည်း မထွက်ရဘူး', 'A shield! It takes one splash for you'] },
  bombs: { color: '#ff6fb5', name: ['မှင်ဗုံး ၂ လုံး', 'Two paint bombs'], note: ['မှင်ဗုံး ၂ လုံး ရပြီ! G နှိပ်ပြီး ပစ်', 'Two paint bombs! Press G to throw'] },
  quick: { color: '#b6ff5c', name: ['အမြန်ပြေးဖိနပ်', 'Quick shoes'], note: ['၁၅ စက္ကန့် အမြန်ပြေးလို့ရပြီ!', 'Quick shoes! Fifteen seconds of speed'] },
};
export interface Present { kind: Gift; x: number; y: number; z: number; /** Seconds until it is there again. */ away: number; }

/** One cable from each high roof that has a clear way down, to another roof if it can be, or to the street. */
function strung(arena: Arena): Zip[] {
  const out: Zip[] = [], used = new Set<Climb>();
  const streets: P2[] = [{ x: 238, z: 15.5 }, { x: 238, z: 39.5 }, { x: 208, z: 4 }, { x: 222.5, z: 4 }, { x: 273, z: 4 }, { x: 299, z: 8 }, { x: 200, z: 54 }, { x: 230, z: 54 }, { x: 265, z: 54 }, { x: 302, z: 50 }, { x: 184, z: 10 }, { x: 184, z: 50 }];
  const high = arena.climbs.filter((c) => c.tower || c.y > 11).sort((a, b) => b.y - a.y);
  for (const c of high) {
    const mid = { x: (c.roof.x0 + c.roof.x1) / 2, z: (c.roof.z0 + c.roof.z1) / 2 };
    const starts = arena.ring(c);
    const ends: { p: P3; to: Climb | null }[] = [
      ...arena.climbs.filter((q) => q !== c && q.y < c.y - 3 && !used.has(q)).flatMap((q) => arena.ring(q).map((r) => ({ p: { ...r, y: q.y }, to: q as Climb | null }))),
      ...streets.map((q) => ({ p: { ...q, y: GROUND }, to: null })),
    ];
    let best: Zip | null = null, score = Infinity;
    for (const s of starts) for (const { p, to } of ends) {
      const flat = Math.hypot(p.x - s.x, p.z - s.z), drop = c.y - p.y;
      if (flat < 16 || flat > 115 || drop / flat > 1.7 || drop / flat < 0.09) continue;
      // off the edge, not back over the roof
      if ((p.x - s.x) * (s.x - mid.x) + (p.z - s.z) * (s.z - mid.z) < 0) continue;
      const v = Math.abs(flat - 65) * 0.4 + (to ? 0 : 12) + drop / flat * 9;
      if (v >= score) continue;
      const a = { x: s.x, y: c.y + GRIP + 1.05 + Math.min(1.5, drop / flat), z: s.z }, b = { x: p.x, y: p.y + GRIP + (to ? 1.05 : 0.25), z: p.z };
      const ux = -(b.z - a.z) / flat, uz = (b.x - a.x) / flat;
      let clear = true;
      for (const side of [0, -0.45, 0.45]) for (const h of [0.15, -GRIP * 0.5, -GRIP + 0.05]) clear &&= !arena.cast(a.x + ux * side, a.y + h, a.z + uz * side, b.x - a.x, b.y - a.y, b.z - a.z);
      if (!clear) continue;
      score = v;
      best = { from: c, a, b, start: { ...s, y: c.y }, end: p, to, length: Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) };
    }
    if (best) { out.push(best); if (best.to) used.add(best.to); }
  }
  return out;
}

export function createExtras(host: MoodHost, arena: Arena) {
  const root = new THREE.Group();
  root.visible = false;
  host.scene.add(root);
  let zips: Zip[] | null = null;
  const presents: Present[] = [];
  const shape = new THREE.OctahedronGeometry(0.34, 0);
  const gems = (['shield', 'bombs', 'quick'] as const).map((kind) => {
    const o = new THREE.Group(), color = GIFTS[kind].color;
    o.add(new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.3 })));
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 5, 12, 1, true).translate(0, 2.2, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
    o.add(glow);
    root.add(o);
    return o;
  });
  const arrows = new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 0.7, 4).translate(0, 0.35, 0), new THREE.MeshBasicMaterial({ color: '#58e08a' }), arena.climbs.length);
  arrows.frustumCulled = false;
  root.add(arrows);

  function string() {
    zips = strung(arena);
    const steel = new THREE.MeshStandardMaterial({ color: '#20262b', roughness: 0.5 }), bright = new THREE.MeshStandardMaterial({ color: '#ffcf3a', emissive: '#ffcf3a', emissiveIntensity: 0.3, roughness: 0.5 });
    const line = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), steel, zips.length), posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.07, 1, 8), bright, zips.length * 2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), flat = new THREE.Quaternion();
    zips.forEach((z, i) => {
      a.set(z.a.x, z.a.y, z.a.z); b.set(z.b.x, z.b.y, z.b.z);
      d.subVectors(b, a);
      q.setFromUnitVectors(up, d.clone().normalize());
      line.setMatrixAt(i, m.compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, z.length, 1)));
      const post = (n: number, top: P3, foot: number) => posts.setMatrixAt(n, m.compose(new THREE.Vector3(top.x, (top.y + foot) / 2, top.z), flat, new THREE.Vector3(1, top.y - foot, 1)));
      post(i * 2, z.a, z.start.y); post(i * 2 + 1, z.b, z.end.y);
    });
    for (const o of [line, posts]) { o.frustumCulled = false; root.add(o); }
  }

  /** Somewhere out in the streets, not where somebody stands or another one lies. */
  function place(g: Present, from: P2[]) {
    for (let i = 0; i < 60; i++) {
      const s = arena.spots[Math.floor(Math.random() * arena.spots.length)];
      if (!s || from.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < 11) || presents.some((q) => q !== g && Math.hypot(q.x - s.x, q.z - s.z) < 18)) continue;
      g.x = s.x; g.z = s.z; g.y = host.world.surface(s.x, s.z, GROUND); g.away = 0;
      return;
    }
  }
  const m = new THREE.Matrix4();
  return {
    get zips() { return zips ?? []; },
    presents,
    open(near: P2[]) {
      if (!zips) string();
      root.visible = true;
      presents.length = 0;
      for (const kind of ['shield', 'bombs', 'quick'] as const) { const g: Present = { kind, x: 0, y: 0, z: 0, away: 1 }; presents.push(g); place(g, near); }
    },
    close() { root.visible = false; presents.length = 0; },
    update(dt: number, time: number, you: P3 | null): Gift | null {
      if (!root.visible) return null;
      let got: Gift | null = null;
      presents.forEach((g, i) => {
        if (g.away > 0 && (g.away -= dt) <= 0) place(g, you ? [you] : []);
        const o = gems[i];
        o.visible = g.away <= 0;
        o.position.set(g.x, g.y + 0.85 + Math.sin(time * 2.4 + i) * 0.1, g.z);
        o.children[0].rotation.y = time * 1.6;
        if (o.visible && you && Math.hypot(you.x - g.x, you.z - g.z) < 1.25 && Math.abs(you.y - g.y) < 1.2) { got = g.kind; g.away = 35; }
      });
      arena.climbs.forEach((c, i) => { const f = c.path[0]; arrows.setMatrixAt(i, m.makeTranslation(f.x, f.y + 2.75 + Math.abs(Math.sin(time * 2.6)) * 0.35, f.z)); });
      arrows.instanceMatrix.needsUpdate = true;
      return got;
    },
  };
}
export type Extras = ReturnType<typeof createExtras>;
