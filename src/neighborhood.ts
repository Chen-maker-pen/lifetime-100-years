import * as THREE from 'three';
import { BED } from './life';
import { surfaceMap, type Surface } from './surfaces';

export function createNeighborhood() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#bbcfdb');
  scene.fog = new THREE.Fog('#bbcfdb', 38, 82);
  scene.add(new THREE.HemisphereLight('#dae8ff', '#797463', 1.7));
  const sun = new THREE.DirectionalLight('#ffe6c2', 2.65);
  sun.position.set(-23, 32, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -40;
  sun.shadow.camera.right = sun.shadow.camera.top = 40;
  sun.shadow.camera.far = 105;
  sun.shadow.normalBias = .045;
  scene.add(sun);

  const obstacles: THREE.Box2[] = [];
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  function material(color: string) {
    let existing = materials.get(color);
    if (!existing) {
      existing = new THREE.MeshStandardMaterial({ color, roughness: 0.86 });
      materials.set(color, existing);
    }
    return existing;
  }

  const block = new THREE.BoxGeometry();
  const ball = new THREE.IcosahedronGeometry(1, 2);
  const surfaceMaterials = new Map<string, THREE.MeshStandardMaterial>();

  function finish(mesh: THREE.Mesh, kind: Surface, repeatX: number, repeatY: number) {
    const base = mesh.material as THREE.MeshStandardMaterial;
    const key = `${base.uuid}/${kind}/${repeatX}/${repeatY}`;
    let textured = surfaceMaterials.get(key);
    if (!textured) {
      textured = base.clone();
      textured.map = surfaceMap(kind, repeatX, repeatY);
      surfaceMaterials.set(key, textured);
    }
    mesh.material = textured;
  }
  function box(parent: THREE.Object3D, color: string, x: number, y: number, z: number,
    width: number, height: number, depth: number, solid = false) {
    const mesh = new THREE.Mesh(block, material(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.castShadow = height > .14;
    mesh.receiveShadow = true;
    parent.add(mesh);
    if (solid) {
      const radius = 0.27;
      obstacles.push(new THREE.Box2(
        new THREE.Vector2(x - width / 2 - radius, z - depth / 2 - radius),
        new THREE.Vector2(x + width / 2 + radius, z + depth / 2 + radius),
      ));
    }
    return mesh;
  }
  function blob(parent: THREE.Object3D, color: string, x: number, y: number, z: number,
    width: number, height: number, depth: number) {
    const mesh = new THREE.Mesh(ball, material(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.castShadow = height > .14;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  finish(box(scene, '#829077', 0, -.19, 0, 180, .3, 180), 'grass', 30, 30);
  finish(box(scene, '#737675', 0, -.035, 13, 75, .08, 6), 'asphalt', 27, 3);
  finish(box(scene, '#737675', 17, -.03, 0, 6, .08, 70), 'asphalt', 3, 27);
  for (const z of [9, 17]) {
    finish(box(scene, '#b7b0a4', 0, -.015, z, 75, .09, 1.7), 'concrete', 22, 1);
    for (let x = -36; x <= 36; x += 1.6) {
      if (Math.abs(x - 17) > 4) box(scene, '#827d72', x, .032, z, .018, .003, 1.7);
    }
  }
  for (const x of [13, 21]) {
    finish(box(scene, '#b7b0a4', x, -.01, 0, 1.7, .09, 70), 'concrete', 1, 22);
  }
  for (let x = -34; x <= 34; x += 3) {
    if (Math.abs(x - 17) > 4) box(scene, '#cfbd8e', x, .012, 13, 1.35, .02, .09);
  }
  for (let x = 14.5; x < 20; x += .75) {
    box(scene, '#cbc9bd', x, .013, 9, .32, .014, 1.5);
  }

  // The starter home uses a cutaway front so the follow camera sees inside.
  box(scene, '#cbbb92', 0, -.045, -3, 10, .12, 8);
  finish(box(scene, '#c7a681', 0, .023, -3, 9.8, .027, 7.9), 'wood', 3, 5);
  for (const x of [-5, 5]) box(scene, '#577467', x, .66, -3, .24, 1.32, 8, true);
  box(scene, '#c5bfae', 0, 1.29, -7, 10, 2.58, .24, true);
  box(scene, '#928676', 0, .10, -6.86, 9.8, .17, .055);
  for (const x of [-3.05, 3.05]) {
    box(scene, '#756b61', x, 1.7, -6.86, 1.74, 1.02, .09);
    box(scene, '#657d88', x, 1.7, -6.80, 1.58, .85, .04);
    box(scene, '#a4b3b8', x, 1.90, -6.77, 1.54, .42, .02);
    box(scene, '#dcd5c8', x, 1.7, -6.75, .04, .87, .04);
    box(scene, '#dcd5c8', x, 1.7, -6.75, 1.57, .04, .04);
    box(scene, '#c6b9a8', x, 1.21, -6.76, 1.87, .08, .28);
  }
  for (const x of [-3.2, 3.2]) box(scene, '#577467', x, .46, 1, 3.6, .9, .24, true);
  box(scene, '#ece1ca', 0, .01, 5, 2.6, .05, 8);
  finish(box(scene, '#aa8e71', .1, .04, -2.4, 3.3, .04, 2.4), 'linen', 3, 3);
  box(scene, '#4d3731', BED.x, .25, BED.z, 1.45, .48, 2.55, true);
  box(scene, '#fff0cf', BED.x, .52, BED.z, 1.39, .18, 2.42);
  finish(box(scene, '#537779', BED.x, .64, BED.z + .32, 1.41, .09, 1.73), 'linen', 2, 2);
  box(scene, '#fffbde', BED.x, .68, BED.z - .81, .93, .14, .39);
  box(scene, '#946343', 3.5, .48, -5.5, 1.4, .96, .85, true);
  box(scene, '#a48567', 3.5, 1.02, -5.5, 1.5, .12, .95);
  for (const y of [.29, .55, .81]) {
    box(scene, '#b49778', 3.5, y, -5.06, 1.26, .20, .055);
    box(scene, '#514b45', 3.5, y, -5.012, .23, .035, .055);
  }
  box(scene, '#766657', -4.5, .34, -5.45, .63, .67, .62, true);
  box(scene, '#62584d', -4.5, .83, -5.45, .075, .31, .075);
  blob(scene, '#d7c4a5', -4.5, 1.06, -5.45, .23, .16, .23);
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(.35),
    new THREE.MeshBasicMaterial({ color: '#ffc24c' }));
  marker.position.set(BED.x, 1.7, BED.z);
  scene.add(marker);

  function house(x: number, z: number, siding: string, roof: string) {
    box(scene, '#aaa298', x, .18, z, 6.7, .36, 5.46);
    finish(box(scene, siding, x, 1.78, z, 6.6, 3.04, 5.4, true), 'siding', 3, 2);
    const profile = new THREE.Shape().moveTo(-3.3, 0).lineTo(3.3, 0).lineTo(0, 1.3).closePath();
    const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(profile, { depth: 5.4, bevelEnabled: false }), material(siding));
    gable.position.set(x, 3.3, z - 2.7);
    gable.castShadow = true;
    gable.receiveShadow = true;
    scene.add(gable);
    for (const side of [-1, 1]) {
      const panel = box(scene, roof, x + side * 1.85, 3.95, z, 4, .16, 6.08);
      panel.rotation.z = -side * .375;
      finish(panel, 'shingles', 3, 5);
      const windowX = x + side * 2.06;
      box(scene, '#e2dcd0', windowX, 1.79, z + 2.72, 1.34, 1.13, .12);
      box(scene, '#455f6e', windowX, 1.79, z + 2.8, 1.06, .88, .09);
      box(scene, '#a0afb6', windowX, 2.02, z + 2.85, 1.02, .38, .012);
      box(scene, '#dfdad0', windowX, 1.79, z + 2.87, .036, .91, .025);
      box(scene, '#dfdad0', windowX, 1.79, z + 2.87, 1.09, .036, .025);
      box(scene, '#c7c0b2', windowX, 1.22, z + 2.81, 1.42, .08, .29);
    }
    box(scene, '#e0d8ca', x, 1.21, z + 2.72, 1.2, 2.16, .13);
    box(scene, '#645447', x, 1.19, z + 2.81, .96, 2.02, .09);
    box(scene, '#aa9465', x + .32, 1.15, z + 2.88, .085, .055, .07);
    box(scene, '#aaa298', x, .10, z + 3.07, 1.65, .19, .8);
    box(scene, '#a39487', x - 2.2, 3.92, z - .85, .57, 1.38, .55);
    box(scene, '#756e67', x - 2.2, 4.62, z - .85, .68, .13, .65);
    finish(box(scene, '#bdb4a5', x, .018, z + 4.48, 1.35, .06, 3), 'concrete', 1, 2);
  }

  house(-12, -2, '#d9ccbb', '#55524f');
  house(9, -3, '#bfa598', '#504844');
  house(-10, 22, '#c6c7b7', '#525851');
  house(26, 3, '#cec5ae', '#5d5047');
  house(-22, -5, '#aeb8aa', '#555954');
  house(5, 23, '#c9afa1', '#635650');

  for (const x of [-21, -7, 7, 25]) {
    box(scene, '#656963', x, 2, 8, .09, 4, .09, true);
    box(scene, '#656963', x, 3.97, 8.39, .08, .08, .83);
    box(scene, '#414847', x, 3.94, 8.82, .29, .15, .47);
    box(scene, '#e5d8bb', x, 3.85, 8.82, .23, .035, .35);
  }
  for (const x of [-12, 9, 26]) {
    const z = x === 26 ? 8.2 : 7.3;
    box(scene, '#776c57', x - 1.7, .43, z, .12, .85, .12, true);
    box(scene, '#374546', x - 1.7, .92, z, .34, .27, .58);
    box(scene, '#9c5845', x - 1.5, .96, z, .035, .045, .23);
  }

  const trees = [[-7, 6], [6, 5], [-17, 6], [-27, 4], [11, 6], [-20, 20],
    [-2, 21], [11, 25], [23, 11], [30, -5], [-9, -11], [6, -12], [-19, -12], [0, -17],
    [25, -14], [33, 19], [-33, -12], [21, 27]];
  trees.forEach(([x, z], index) => {
    box(scene, '#795b42', x, 1, z, .37, 2.05, .4, true);
    const leaves = ['#566e47', '#405b39', '#69784a', '#596b42'];
    for (let cluster = 0; cluster < 10; cluster++) {
      const angle = cluster * 2.4 + index * 1.2;
      const radius = cluster < 7 ? .78 : .33;
      blob(scene, leaves[(index + cluster) % leaves.length],
        x + Math.sin(angle) * radius, 2.25 + cluster * .14, z + Math.cos(angle) * radius,
        .77, .87, .7);
    }
  });

  const player = new THREE.Group();
  const avatar = new THREE.Group();
  player.add(avatar);
  scene.add(player);
  blob(avatar, '#746557', 0, 1.05, 0, .245, .35, .145);
  blob(avatar, '#ab795d', 0, 1.47, 0, .11, .15, .108);
  blob(avatar, '#332c27', 0, 1.54, .018, .112, .098, .106);
  blob(avatar, '#464e4a', 0, 1.08, .148, .17, .234, .11);
  const legs = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(.13 * side, .73, 0);
    avatar.add(pivot);
    blob(pivot, '#37434a', 0, -.21, 0, .107, .28, .098);
    blob(pivot, '#37434a', 0, -.47, .016, .081, .23, .083);
    blob(pivot, '#ddd5c7', 0, -.66, -.045, .085, .064, .135);
    const arm = blob(avatar, '#746557', side * .235, 1.04, 0, .073, .24, .08);
    arm.rotation.z = side * .12;
    blob(avatar, '#ab795d', side * .266, .78, 0, .054, .081, .055);
    return pivot;
  });

  const point = new THREE.Vector2();
  function walkable(x: number, z: number) {
    if (Math.abs(x) > 35 || Math.abs(z) > 35) return false;
    point.set(x, z);
    return !obstacles.some((bounds) => bounds.containsPoint(point));
  }

  return { scene, player, avatar, legs, marker, walkable };
}
