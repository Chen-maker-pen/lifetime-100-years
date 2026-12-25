import * as THREE from 'three';
import { addBox, addRod, Batch, textured } from '../thazin/world';
import type { Textures } from '../thazin/textures';

// The shared places of a village: a gilded pagoda in a small walled court, a
// well with its pulley, a tea stall with low stools, and painted boards.

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export class Landmarks {
  private white: THREE.Material;
  private gold = new THREE.MeshStandardMaterial({ color: '#d9aa3e', roughness: 0.32, metalness: 0.7 });
  private wood: THREE.Material;
  private dark: THREE.Material;
  private stone: THREE.Material;
  private bamboo: THREE.Material;
  private thatch: THREE.Material;
  private clay: THREE.Material;
  private water = new THREE.MeshStandardMaterial({ color: '#2f4a48', roughness: 0.08 });
  private blue = new THREE.MeshStandardMaterial({ color: '#2f6c8f', roughness: 0.6 });
  private red = new THREE.MeshStandardMaterial({ color: '#9b2f22', roughness: 0.6 });

  constructor(tex: Textures) {
    this.white = textured(tex.stone, { roughness: 0.85, bumpScale: 0.8, color: '#fffaf0' });
    this.wood = textured(tex.wood, { roughness: 0.8, bumpScale: 2, color: '#c9ae93' });
    this.dark = textured(tex.wood, { roughness: 0.86, bumpScale: 2, color: '#7f624c' });
    this.stone = textured(tex.stone, { roughness: 0.92, bumpScale: 2.4 });
    this.bamboo = textured(tex.bamboo, { roughness: 0.5, bumpScale: 2.2 });
    this.thatch = textured(tex.thatch, { roughness: 0.96, bumpScale: 5, color: '#cfc6b4' });
    this.clay = textured(tex.dirt, { roughness: 0.7, bumpScale: 1, color: '#d98a5c' });
  }

  private put(b: Batch, parent: THREE.Object3D, x: number, y: number, z: number, r = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = r;
    b.build(g);
    parent.add(g);
    return g;
  }

  /** About 9 m tall; blocks a 6 m square. */
  pagoda(parent: THREE.Object3D, x: number, y: number, z: number, r = 0) {
    const b = new Batch();
    const at = (g: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number) => b.add(g, m, new THREE.Matrix4().makeTranslation(px, py, pz));
    addBox(b, this.white, 0, 0.05, 0, 6, 0.7, 6, 1.4);
    addBox(b, this.white, 0, 0.65, 0, 4.7, 0.5, 4.7, 1.4);
    at(new THREE.CylinderGeometry(1.75, 2.05, 0.5, 8), this.white, 0, 1.15, 0);
    const bell = [[1.72, 0], [1.75, 0.25], [1.5, 0.4], [1.42, 0.8], [1.25, 1.5], [0.8, 2.2], [0.55, 2.6], [0.6, 2.75], [0.42, 2.95], [0.46, 3.1], [0.32, 3.3], [0.35, 3.45], [0.24, 3.65], [0.3, 4.1], [0.2, 4.6], [0.06, 5.6], [0.02, 6.6]]
      .map(([rr, h]) => new THREE.Vector2(rr, h));
    at(new THREE.LatheGeometry(bell, 24), this.gold, 0, 1.4, 0);
    at(new THREE.ConeGeometry(0.34, 0.5, 10, 1, true), this.gold, 0, 7.4, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      at(new THREE.ConeGeometry(0.3, 1.1, 10), this.gold, sx * 2.05, 1.45, sz * 2.05);
      addBox(b, this.white, sx * 2.7, 0.7, sz * 2.7, 0.4, 0.7, 0.4, 1);
      at(new THREE.SphereGeometry(0.2, 10, 8), this.gold, sx * 2.7, 1.2, sz * 2.7);
    }
    // an offering table with flower pots at the front
    addBox(b, this.stone, 0, 0.75, 2.75, 1.3, 0.7, 0.4, 0.8);
    for (const px of [-0.4, 0, 0.4]) {
      at(new THREE.CylinderGeometry(0.08, 0.06, 0.2, 8), this.clay, px, 1.2, 2.75);
      at(new THREE.SphereGeometry(0.13, 8, 6), px ? this.red : this.gold, px, 1.38, 2.75);
    }
    return this.put(b, parent, x, y, z, r);
  }

  well(parent: THREE.Object3D, x: number, y: number, z: number) {
    const b = new Batch();
    b.add(new THREE.CylinderGeometry(0.85, 0.95, 1.1, 18, 1, true), this.stone, new THREE.Matrix4().makeTranslation(0, 0.35, 0));
    b.add(new THREE.TorusGeometry(0.85, 0.1, 6, 20).rotateX(Math.PI / 2), this.stone, new THREE.Matrix4().makeTranslation(0, 0.9, 0));
    b.add(new THREE.CircleGeometry(0.82, 18).rotateX(-Math.PI / 2), this.water, new THREE.Matrix4().makeTranslation(0, 0.5, 0));
    b.add(new THREE.CylinderGeometry(2, 2.1, 0.12, 20), this.stone, new THREE.Matrix4().makeTranslation(0, 0.01, 0));
    for (const s of [-1, 1]) addRod(b, this.dark, v3(s * 1.05, -0.4, 0), v3(s * 1.05, 2.3, 0), 0.08, 0.07, 0.6, 7);
    addRod(b, this.dark, v3(-1.2, 2.25, 0), v3(1.2, 2.25, 0), 0.07, 0.07, 0.6, 7);
    b.add(new THREE.TorusGeometry(0.17, 0.04, 6, 16), this.dark, new THREE.Matrix4().makeTranslation(0, 2.0, 0));
    addRod(b, this.bamboo, v3(0.16, 2.0, 0), v3(0.16, 1.15, 0), 0.012, 0.012, 1, 4);
    b.add(new THREE.CylinderGeometry(0.17, 0.13, 0.28, 10), this.dark, new THREE.Matrix4().makeTranslation(0.16, 1.05, 0));
    for (const [px, pz] of [[1.35, 0.8], [1.6, 0.3]]) b.add(new THREE.SphereGeometry(0.2, 12, 9), this.clay, new THREE.Matrix4().makeTranslation(px, 0.25, pz));
    return this.put(b, parent, x, y, z);
  }

  /** An open thatched stall; the counter is behind, stools in front (+z is the back). */
  tea(parent: THREE.Object3D, x: number, y: number, z: number, r = 0) {
    const b = new Batch();
    const at = (g: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number) => b.add(g, m, new THREE.Matrix4().makeTranslation(px, py, pz));
    for (const px of [-2.4, 2.4]) for (const [pz, h] of [[-1.9, 2.3], [1.9, 2.3], [0, 3.2]]) addRod(b, this.bamboo, v3(px, -0.5, pz), v3(px, h, pz), 0.07, 0.06, 0.5, 7);
    for (const s of [-1, 1]) addBox(b, this.thatch, 0, 2.72, s * 1.15, 5.8, 0.2, 2.75, 1.8, new THREE.Euler(s * 0.42, 0, 0));
    addBox(b, this.wood, 0, 0.5, 1.35, 3, 0.9, 0.6, 0.8);
    addBox(b, this.wood, 0, 0.98, 1.35, 3.2, 0.06, 0.75, 0.8);
    at(new THREE.SphereGeometry(0.2, 12, 9).scale(1, 0.85, 1), this.dark, -0.9, 1.18, 1.35);
    for (let i = 0; i < 6; i++) at(new THREE.CylinderGeometry(0.045, 0.035, 0.09, 8), this.white, -0.3 + i * 0.16, 1.06, 1.3);
    for (const px of [0.9, 1.15]) at(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 10), this.gold, px, 1.16, 1.4);
    for (const px of [-1.2, 1.3]) {
      at(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 16), this.wood, px, 0.5, -0.7);
      at(new THREE.CylinderGeometry(0.06, 0.2, 0.48, 8), this.dark, px, 0.25, -0.7);
      for (const a of [0.6, 2.4, 4.4]) at(new THREE.CylinderGeometry(0.17, 0.2, 0.3, 10), this.blue, px + Math.cos(a) * 0.8, 0.15, -0.7 + Math.sin(a) * 0.8);
    }
    return this.put(b, parent, x, y, z, r);
  }
}

const FONT = "system-ui, -apple-system, 'Myanmar Sangam MN', 'Myanmar MN', 'Noto Sans Myanmar', sans-serif";

/** A board on two posts, readable from both sides. */
export function wayBoard(parent: THREE.Object3D, my: string, en: string, x: number, y: number, z: number, r: number, w = 2.6, bg = '#2f4a2f') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 150;
  const c = canvas.getContext('2d')!;
  c.fillStyle = bg;
  c.fillRect(0, 0, 512, 150);
  c.strokeStyle = '#f6f0d8';
  c.lineWidth = 5;
  c.strokeRect(8, 8, 496, 134);
  c.fillStyle = '#f6f0d8';
  c.textAlign = 'center';
  c.font = `600 50px ${FONT}`;
  c.fillText(my, 256, 74, 470);
  c.font = `600 30px ${FONT}`;
  c.fillText(en, 256, 122, 470);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const g = new THREE.Group();
  const post = new THREE.MeshStandardMaterial({ color: '#4a3322', roughness: 0.85 });
  const face = new THREE.MeshStandardMaterial({ map, roughness: 0.75 });
  const h = w * 150 / 512;
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.6 + h, 7), post);
    p.position.set(s * (w / 2 + 0.06), 0.8 + h / 2, 0);
    p.castShadow = true;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), face);
    f.position.set(0, 1.75 + h / 2, s * 0.03);
    if (s < 0) f.rotation.y = Math.PI;
    g.add(p, f);
  }
  g.position.set(x, y, z);
  g.rotation.y = r;
  parent.add(g);
  return g;
}
