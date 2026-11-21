// East wing additions on the 1st floor: the boys' and girls' bathrooms (down the hall on
// the right) and the elevator shaft. Room 107 is a normal north classroom (layout.js).
import * as THREE from 'three';
import { cylGeo } from '../engine/builder.js';
import * as L from './layout.js';

const H1 = L.CEIL;

export function buildWing(sb) {
  bathrooms(sb);
  elevatorShaft(sb);
}

// ------------------------------------------------------------------ bathrooms
function bathrooms(sb) {
  const { b, M, T } = sb;
  const B = L.BATH;
  const P = b.physics;
  // floors + ceilings
  sb.floor('bathB', M.mosaic, B.x0, B.z0, B.mid, B.z1);
  sb.floor('bathG', M.mosaic, B.mid, B.z0, B.x1, B.z1);
  sb.ceiling('bathB', B.x0, B.z0, B.mid, B.z1, H1, { lights: [[54.0, 3.6, 1.2, 0.6], [54.9, 6.1, 1.2, 0.6]] });
  sb.ceiling('bathG', B.mid, B.z0, B.x1, B.z1, H1, { lights: [[58.0, 3.6, 1.2, 0.6], [57.1, 6.1, 1.2, 0.6]] });
  // west wall (library | boys)
  sb.wallZ(2.1, B.z1, B.x0, 0.2, 0, H1 + 0.1, [], {
    neg: [{ a: 2.1, b: B.z1, zone: 'r106', mat: M.wallWarm, y1: L.LIB.ceil + 0.1 }],
    pos: [{ a: 2.1, b: B.z1 - 0.1, zone: 'bathB', mat: M.tileWall }],
  });
  // south wall (bathrooms | library)
  sb.wallX(B.x0 - 0.1, B.x1, B.z1, 0.2, 0, H1 + 0.1, [], {
    neg: [{ a: B.x0 + 0.1, b: B.mid, zone: 'bathB', mat: M.tileWall }, { a: B.mid, b: B.x1, zone: 'bathG', mat: M.tileWall }],
    pos: [{ a: B.x0 - 0.1, b: B.x1, zone: 'r106', mat: M.wallWarm, y1: L.LIB.ceil + 0.1 }],
  });
  // divider
  sb.wallZ(2.1, B.z1 - 0.1, B.mid, 0.16, 0, H1 + 0.1, [], {
    neg: [{ a: 2.1, b: B.z1 - 0.1, zone: 'bathB', mat: M.tileWall }],
    pos: [{ a: 2.1, b: B.z1 - 0.1, zone: 'bathG', mat: M.tileWall }],
  });
  // accent tile band + base
  const band = (zone, mat, x0, x1, z0, z1) => {
    b.box(mat, x0, 1.12, z0, x1, 1.26, z1, { zone, cast: false });
    b.box(M.plasticBlack, x0, 0, z0, x1, 0.1, z1, { zone, cast: false });
  };
  for (const [zone, mat, x0, x1, door] of [['bathB', M.tileAccent, B.x0 + 0.1, B.mid - 0.08, B.boysDoor], ['bathG', M.tileAccentPink, B.mid + 0.08, B.x1, B.girlsDoor]]) {
    const dw = L.DOOR_W / 2 + 0.06;
    band(zone, mat, x0, door - dw, 2.1, 2.112);
    band(zone, mat, door + dw, x1, 2.1, 2.112);
    band(zone, mat, x0, x1, B.z1 - 0.112, B.z1 - 0.1);
    band(zone, mat, x0, x0 + 0.012, 2.1, B.z1 - 0.1);
    band(zone, mat, x1 - 0.012, x1, 2.1, B.z1 - 0.1);
  }

  // stalls (2 per room) along the south wall
  const stall = (zone, mat, x0, x1, side) => {
    const z0 = 5.25, z1 = B.z1 - 0.1, top = 1.9, lift = 0.25;
    // side partitions
    for (const x of [x0, x1]) {
      b.box(mat, x - 0.015, lift, z0, x + 0.015, top, z1, { zone });
      P.addCollider(x - 0.03, z0, x + 0.03, z1, 0, top, 'stall');
    }
    // front panel with a door (slightly open)
    const dw = Math.min(0.62, x1 - x0 - 0.18);
    const dx0 = side > 0 ? x1 - 0.05 - dw : x0 + 0.05;
    const dx1 = dx0 + dw;
    if (dx0 > x0 + 0.02) b.box(mat, x0, lift, z0 - 0.015, dx0, top, z0 + 0.015, { zone });
    if (dx1 < x1 - 0.02) b.box(mat, dx1, lift, z0 - 0.015, x1, top, z0 + 0.015, { zone });
    // the door itself, swung open ~35 degrees into the stall
    const hinge = side > 0 ? dx1 : dx0;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(hinge - side * Math.cos(0.6) * dw / 2, (lift + top) / 2, z0 + Math.sin(0.6) * dw / 2),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side * 0.6, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    b.geom(mat, new THREE.BoxGeometry(dw, top - lift, 0.03), m, { zone });
    b.box(M.chrome, x0, top - 0.03, z0 - 0.03, x1, top, z0 + 0.03, { zone, cast: false });
    // block walking into the stall (you "use" it with the Use button instead)
    P.addCollider(x0, z0 - 0.03, x1, z0 + 0.03, 0, top, 'stall');
    // toilet
    const tx = (x0 + x1) / 2;
    b.geom(M.porcelain, cylGeo(0.19, 0.15, 0.4, 18), new THREE.Matrix4().makeTranslation(tx, 0.2, z1 - 0.42), { zone });
    b.geom(M.porcelain, new THREE.TorusGeometry(0.17, 0.035, 8, 20).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(tx, 0.42, z1 - 0.42), { zone });
    b.geom(M.plasticBlack, new THREE.CircleGeometry(0.15, 18).rotateX(-Math.PI / 2), new THREE.Matrix4().makeTranslation(tx, 0.385, z1 - 0.42), { zone, cast: false });
    b.box(M.porcelain, tx - 0.2, 0.36, z1 - 0.2, tx + 0.2, 0.78, z1 - 0.02, { zone });
    b.box(M.chrome, tx + 0.1, 0.74, z1 - 0.21, tx + 0.16, 0.76, z1 - 0.17, { zone, cast: false });
    // toilet paper
    const px = side > 0 ? x0 + 0.05 : x1 - 0.05;
    b.box(M.chrome, px - 0.03, 0.72, z1 - 0.62, px + 0.03, 0.82, z1 - 0.44, { zone, cast: false });
    b.geom(M.paper, cylGeo(0.055, 0.055, 0.11, 12).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(px + (side > 0 ? 0.07 : -0.07), 0.74, z1 - 0.53), { zone, cast: false });
    sb.interactables.push({ type: 'stall', x: tx, y: 1.0, z: z0 - 0.05, radius: 0.45, reach: 2.0, label: 'Use the stall', bath: zone });
  };
  stall('bathB', M.stallBlue, 53.85, 54.9, 1);
  stall('bathB', M.stallBlue, 54.9, 55.92, 1);
  stall('bathG', M.stallPink, 57.9, 58.92, -1);
  stall('bathG', M.stallPink, 58.92, 59.9, -1);

  // vanities with 2 sinks + the LED mirror (on each room's west wall)
  sb.mirrors = [];
  for (const [zone, wx, led, accent] of [['bathB', B.x0 + 0.1, M.ledGlow, M.tileAccent], ['bathG', B.mid + 0.08, M.ledPink, M.tileAccentPink]]) {
    const z0 = 3.25, z1 = 5.15;
    b.box(M.labTop, wx, 0.84, z0, wx + 0.56, 0.9, z1, { zone });
    b.box(accent, wx, 0.12, z0 + 0.02, wx + 0.5, 0.84, z1 - 0.02, { zone });
    P.addCollider(wx, z0, wx + 0.56, z1, 0, 0.9, 'vanity');
    for (const sz of [3.75, 4.65]) {
      b.geom(M.porcelain, new THREE.SphereGeometry(0.2, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.Matrix4().compose(new THREE.Vector3(wx + 0.3, 0.9, sz), new THREE.Quaternion(), new THREE.Vector3(1, 0.5, 1)), { zone });
      b.geom(M.metalDark, new THREE.CircleGeometry(0.03, 10).rotateX(-Math.PI / 2), new THREE.Matrix4().makeTranslation(wx + 0.3, 0.81, sz), { zone, cast: false });
      // faucet
      b.geom(M.chrome, cylGeo(0.018, 0.022, 0.2, 10), new THREE.Matrix4().makeTranslation(wx + 0.08, 1.0, sz), { zone });
      b.box(M.chrome, wx + 0.08, 1.08, sz - 0.015, wx + 0.22, 1.11, sz + 0.015, { zone });
      sb.interactables.push({ type: 'sink', x: wx + 0.3, y: 0.95, z: sz, radius: 0.28, reach: 1.9, label: 'Wash your hands', bath: zone });
    }
    // soap
    b.box(M.plasticWhite, wx + 0.04, 0.9, 4.18, wx + 0.12, 1.08, 4.26, { zone });
    // mirror frame + LED strip (the Reflector is added in world.js)
    const mz0 = 3.3, mz1 = 5.1, my0 = 1.28, my1 = 2.18;
    b.box(led, wx, my0 - 0.035, mz0 - 0.035, wx + 0.02, my1 + 0.035, mz1 + 0.035, { zone, cast: false });
    b.box(M.frameDark, wx, my0 - 0.06, mz0 - 0.06, wx + 0.012, my1 + 0.06, mz1 + 0.06, { zone, cast: false });
    sb.mirrors.push({ zone, x: wx + 0.024, y: (my0 + my1) / 2, z: (mz0 + mz1) / 2, w: mz1 - mz0, h: my1 - my0 });
    sb.interactables.push({ type: 'mirror', x: wx + 0.03, y: 1.75, z: 4.2, radius: 0.6, reach: 2.2, label: 'Look in the mirror', bath: zone });
    // paper towels + trash + hand dryer + poster
    const ex = zone === 'bathB' ? B.mid - 0.08 : B.x1 - 0.02;
    b.box(M.plasticWhite, ex - 0.12, 1.2, 3.4, ex, 1.55, 3.75, { zone });
    b.geom(M.metalGrey, cylGeo(0.2, 0.18, 0.62, 14), new THREE.Matrix4().makeTranslation(ex - 0.3, 0.31, 4.1), { zone, collide: true });
    b.box(M.chrome, ex - 0.14, 1.0, 4.6, ex, 1.25, 4.9, { zone });
    sb.picture(T.washHandsTex, zone, ex - 0.005, 1.9, 4.75, 0.5, 0.33, 'nx');
  }
}

// ------------------------------------------------------------------ elevator shaft
function elevatorShaft(sb) {
  const { b, M, T } = sb;
  const E = L.ELEV;
  const P = b.physics;
  const top = L.ROOF;
  // shaft walls (both floors). Interior faces are brushed steel / concrete.
  b.box(M.concrete, E.x0, -0.3, E.z0, E.x0 + 0.2, top, E.inZ1, { zone: 'global' });
  b.box(M.concrete, E.x1 - 0.2, -0.3, E.z0, E.x1, top, E.inZ1, { zone: 'global' });
  b.box(M.concrete, E.x0, -0.3, E.z0, E.x1, top, E.z0 + 0.2, { zone: 'global' });
  P.addCollider(E.x0, E.z0, E.x0 + 0.2, E.inZ1, -1, top, 'shaft');
  P.addCollider(E.x1 - 0.2, E.z0, E.x1, E.inZ1, -1, top, 'shaft');
  P.addCollider(E.x0, E.z0, E.x1, E.z0 + 0.2, -1, top, 'shaft');
  b.box(M.metalDark, E.inX0, -0.3, E.inZ0, E.inX1, -0.25, E.inZ1, { zone: 'global' });
  // landings on both floors: steel frame, call button, floor number, sign
  for (const [y, zone] of [[0, 'corridor'], [L.FLOOR2_Y, 'floor2']]) {
    const dx0 = E.doorX - E.doorW / 2, dx1 = E.doorX + E.doorW / 2;
    const zf = -1.88;
    b.box(M.steel, dx0 - 0.12, y, zf - 0.04, dx0, y + L.DOOR_H + 0.12, zf, { zone });
    b.box(M.steel, dx1, y, zf - 0.04, dx1 + 0.12, y + L.DOOR_H + 0.12, zf, { zone });
    b.box(M.steel, dx0 - 0.12, y + L.DOOR_H, zf - 0.04, dx1 + 0.12, y + L.DOOR_H + 0.12, zf, { zone });
    b.box(M.steel, dx0, y, -2.12, dx1, y + 0.012, -1.86, { zone, cast: false });
    // call button panel (west of the doors)
    b.box(M.steel, dx0 - 0.42, y + 0.98, zf - 0.01, dx0 - 0.26, y + 1.18, zf + 0.005, { zone, cast: false });
    sb.picture(T.callButtonTex, zone, dx0 - 0.34, y + 1.08, zf + 0.006, 0.13, 0.17, 'pz', { rough: 0.35, emissive: 0.05 });
    sb.interactables.push({ type: 'elevatorCall', floor: y ? 2 : 1, x: dx0 - 0.34, y: y + 1.08, z: zf, radius: 0.5, reach: 2.1, label: 'Call the elevator' });
    // sign
    b.box(M.navy, E.doorX - 0.5, y + 2.45, -1.9, E.doorX + 0.5, y + 2.77, -1.885, { zone, cast: false });
    sb.picture(T.elevatorSignTex, zone, E.doorX, y + 2.61, -1.884, 0.96, 0.3, 'pz', { rough: 0.5 });
  }
  sb.elevator = { ...E };
}
