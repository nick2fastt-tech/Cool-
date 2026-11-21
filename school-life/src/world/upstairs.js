// The 2nd floor: the upstairs hallway, the cafeteria, 201 Art, 202 Spanish (interior in
// rooms.js), the locked music room and the big gym (light orange court, dark blue
// bleachers, two hoops).
import * as THREE from 'three';
import { cylGeo } from '../engine/builder.js';
import * as L from './layout.js';

const Y2 = L.FLOOR2_Y;
const C2 = L.CEIL2;

export function buildUpstairs(sb) {
  hallway(sb);
  cafeteriaShell(sb);
  upRoomShells(sb);
  gym(sb);
}

// ------------------------------------------------------------------ hallway
function hallway(sb) {
  const { b, M, T } = sb;
  const P = b.physics;
  const zone = 'floor2';
  sb.floor(zone, M.floorTile, 0, -2.1, 60, 2.1, Y2);
  const lights = [];
  for (let x = 2.5; x < 59; x += 3.2) lights.push([x, 0, 1.2, 0.6]);
  sb.ceiling(zone, 0, -2, 60, 2, C2, { lights });
  for (const z of [-1.3, 1.3]) b.box(M.yellow, 0.3, Y2, z - 0.07, 59.7, Y2 + 0.004, z + 0.07, { zone, cast: false });
  // north wall with doors (cafeteria, 201, 202, music, elevator)
  const nOps = L.DOORS.filter((d) => d.axis === 'x' && d.z === -2 && d.y).map((d) => ({ a: d.x - d.w / 2, b: d.x + d.w / 2, y0: Y2, y1: Y2 + L.DOOR_H }));
  nOps.push({ a: L.ELEV.doorX - L.ELEV.doorW / 2, b: L.ELEV.doorX + L.ELEV.doorW / 2, y0: Y2, y1: Y2 + L.DOOR_H });
  sb.wallX(0, 60, -2, 0.2, Y2 - 0.4, C2 + 0.1, nOps, {
    pos: [{ a: 0, b: 60, zone, mat: M.wall, y0: Y2 }],
    neg: [
      { a: L.CAF.x0, b: L.CAF.x1, zone: 'r220', mat: M.wallWarm, y0: Y2 },
      ...L.UP_ROOMS.map((r) => ({ a: r.x0, b: r.x1, zone: 'r' + r.id, mat: M.wall, y0: Y2 })),
    ],
  });
  sb.trim(zone, 'x', -1.9, 0, 60, 1, nOps, { wainscot: false, y: Y2 });
  // south side: wall over the auditorium (x 0..20), x 32..34, the gym wall is built by gym()
  b.box(M.wall, 0, Y2, 1.9, 20, C2 + 0.1, 2.0, { zone });
  b.box(M.wall, 32, Y2, 1.9, 34, C2 + 0.1, 2.0, { zone });
  P.addCollider(32, 1.9, 34.1, 2.1, Y2, L.ROOF, 'wall');
  // returns at the balcony opening
  b.box(M.wall, 19.9, Y2, 1.9, 20.1, C2, 2.1, { zone });
  b.box(M.wall, 31.9, Y2, 1.9, 32.1, C2, 2.1, { zone });
  sb.trim(zone, 'x', 1.9, 0, 20, -1, [], { wainscot: false, y: Y2 });
  sb.trim(zone, 'x', 1.85, 32, 60, -1, L.GYM.doors.map((x) => ({ a: x - 0.95, b: x + 0.95, y0: Y2, y1: Y2 + 2 })), { wainscot: false, y: Y2 });
  // ceiling over the balcony
  sb.ceiling(zone, L.LOBBY.x0 + 0.1, 2.0, L.LOBBY.x1 - 0.1, L.LOBBY.balconyZ, C2, { lights: [[23.5, 3.9, 1.2, 0.6], [27.0, 3.9, 1.2, 0.6], [30.5, 3.9, 1.2, 0.6]] });
  b.box(M.plaster, L.LOBBY.x0 + 0.1, C2, L.LOBBY.balconyZ, L.LOBBY.x1 - 0.1, L.ROOF - 0.05, L.LOBBY.balconyZ + 0.04, { zone: 'lobby' });
  // balcony ground + side walls at the lobby
  P.addGroundFlat(L.LOBBY.x0 + 0.1, 1.9, L.LOBBY.x1 - 0.1, L.LOBBY.balconyZ, Y2, 'floor2');
  P.addCollider(L.LOBBY.x0 - 0.1, 2.0, L.LOBBY.x0 + 0.1, L.LOBBY.balconyZ, Y2, L.ROOF, 'wall');
  P.addCollider(L.LOBBY.x1 - 0.1, 2.0, L.LOBBY.x1 + 0.1, L.LOBBY.balconyZ, Y2, L.ROOF, 'wall');
  P.addGroundFlat(0.05, -2.15, 59.95, 2.1, Y2, 'floor2');
  // lockers, boards, posters, signs, clock, fountain
  const lockerRun = (x0, x1, zWall, dir) => {
    const n = Math.floor((x1 - x0) / 0.3);
    if (n < 2) return;
    const w = n * 0.3, sx = (x0 + x1) / 2 - w / 2;
    const zf = zWall + dir * 0.42;
    b.box(M.plasticBlack, sx, Y2, Math.min(zWall, zf - dir * 0.03), sx + w, Y2 + 0.1, Math.max(zWall, zf - dir * 0.03), { zone });
    b.box(M.lockerBody, sx, Y2 + 0.1, Math.min(zWall, zf), sx + w, Y2 + 1.92, Math.max(zWall, zf), { zone });
    for (let i = 0; i < n; i++) b.decal(M.lockerFront, sx + i * 0.3 + 0.15, Y2 + 1.01, zf + dir * 0.002, 0.292, 1.78, dir > 0 ? 'pz' : 'nz', { zone });
    P.addCollider(sx, Math.min(zWall, zf), sx + w, Math.max(zWall, zf), Y2, Y2 + 1.92, 'lockers');
  };
  for (const [a, c] of [[0.6, 10.6], [13.6, 23.6], [24.6, 31.6], [33.6, 43.6], [45.6, 53.6]]) lockerRun(a, c, -1.9, 1);
  for (const [a, c] of [[0.6, 8.0], [10.2, 19.4], [39.4, 54.6]]) lockerRun(a, c, 1.9, -1);
  const board = (x, z, facing, seed) => {
    const n = facing === 'pz' ? 1 : -1;
    b.box(M.woodMid, x - 1.32, Y2 + 2.06, z, x + 1.32, Y2 + 2.94, z + n * 0.03, { zone, cast: false });
    sb.picture(T.bulletinTex(seed), zone, x, Y2 + 2.5, z + n * 0.031, 2.5, 0.8, facing);
  };
  board(6.5, -1.9, 'pz', 2);
  board(28.0, -1.9, 'pz', 5);
  board(48.5, 1.9, 'nz', 3);
  sb.poster('spirit', zone, 4.5, Y2 + 2.45, 1.9, 'nz', 0.5, 0.68);
  sb.poster('kind', zone, 36.2, Y2 + 2.45, 1.9, 'nz', 0.5, 0.68);
  sb.poster('read', zone, 18.2, Y2 + 2.45, -1.9, 'pz', 0.5, 0.68);
  sb.picture(T.upstairsBannerTex, zone, 26, Y2 + 2.62, -1.9, 5.4, 0.7, 'pz', { rough: 0.6 });
  sb.picture(T.cafeWordTex, zone, L.CAF.door, Y2 + 2.72, -1.885, 2.6, 0.38, 'pz', { rough: 0.5, transparent: true });
  sb.picture(T.gymWordTex, zone, (L.GYM.doors[0] + L.GYM.doors[1]) / 2, Y2 + 2.66, 1.84, 4.2, 0.62, 'nz', { rough: 0.5, transparent: true });
  sb.clock(zone, 23.3, Y2 + 2.55, -1.9, 'pz');
  sb.clock(zone, 47.0, Y2 + 2.55, -1.9, 'pz');
  // music room door sign (locked)
  b.box(M.navy, L.MUSIC.door - 1.25, Y2 + 1.25, -1.9, L.MUSIC.door - 0.55, Y2 + 1.6, -1.886, { zone, cast: false });
  sb.picture(T.musicSoonTex, zone, L.MUSIC.door - 0.9, Y2 + 1.425, -1.885, 0.66, 0.33, 'pz', { rough: 0.5 });
  // exit signs at both ends
  for (const [x, facing] of [[0.02, 'px'], [59.98, 'nx']]) {
    b.box(M.white, x - 0.02, Y2 + 2.35, -1.32, x + 0.02, Y2 + 2.6, -0.68, { zone, cast: false });
    sb.picture(T.exitTex, zone, x + (facing === 'px' ? 0.02 : -0.02), Y2 + 2.475, -1.0, 0.6, 0.22, facing, { emissive: 1.2, rough: 0.3 });
  }
  // fountain + trash
  const fx = 34.6;
  b.box(M.steel, fx - 0.35, Y2 + 0.65, 1.5, fx + 0.35, Y2 + 0.95, 1.9, { zone });
  b.box(M.steel, fx - 0.2, Y2 + 0.35, 1.75, fx + 0.2, Y2 + 0.65, 1.9, { zone });
  b.box(M.metalDark, fx - 0.28, Y2 + 0.93, 1.56, fx + 0.28, Y2 + 0.955, 1.82, { zone, cast: false });
  P.addCollider(fx - 0.36, 1.5, fx + 0.36, 1.9, Y2, Y2 + 0.96, 'fountain');
  sb.interactables.push({ type: 'fountain', x: fx, y: Y2 + 1.0, z: 1.62, radius: 0.5, reach: 1.9, label: 'Drink water' });
  for (const [tx, tz] of [[0.32, 1.45], [59.68, 1.45], [32.6, 1.45]]) {
    b.geom(M.metalGrey, cylGeo(0.22, 0.2, 0.75, 16), new THREE.Matrix4().makeTranslation(tx, Y2 + 0.375, tz), { zone, collide: true });
    b.geom(M.metalDark, cylGeo(0.235, 0.235, 0.04, 16), new THREE.Matrix4().makeTranslation(tx, Y2 + 0.77, tz), { zone });
  }
}

// ------------------------------------------------------------------ cafeteria shell
function cafeteriaShell(sb) {
  const { b, M } = sb;
  const C = L.CAF;
  const zone = 'r220';
  sb.floor(zone, M.cafFloor, C.x0, C.z0, C.x1, C.z1, Y2);
  const lights = [];
  for (let x = C.x0 + 2; x < C.x1 - 0.5; x += 3.0) for (const z of [-9.0, -5.8, -3.2]) lights.push([x, z, 1.2, 0.6]);
  sb.ceiling(zone, C.x0, C.z0, C.x1, C.z1, C2, { lights });
  sb.wallZ(-11, -2, C.x0, 0.2, Y2 - 0.4, C2 + 0.1, [], { pos: [{ a: -11, b: -2, zone, mat: M.wallWarm, y0: Y2 }] });
  sb.wallZ(-11, -2, C.x1, 0.2, Y2 - 0.4, C2 + 0.1, [], { neg: [{ a: -11, b: -2, zone, mat: M.wallWarm, y0: Y2 }] });
  // wainscot band (green) + base
  for (const [x0, z0, x1, z1] of [[C.x0 + 0.1, -10.87, C.x1 - 0.1, -10.85], [C.x0 + 0.1, -2.12, C.x1 - 0.1, -2.1]]) {
    b.box(M.cafGreen, x0, Y2 + 0.1, z0, x1, Y2 + 1.0, z1, { zone, cast: false });
  }
  for (const x of [C.x0 + 0.1, C.x1 - 0.12]) b.box(M.cafGreen, x, Y2 + 0.1, -10.85, x + 0.02, Y2 + 1.0, -2.1, { zone, cast: false });
  b.physics.addGroundFlat(C.x0 + 0.1, C.z0 + 0.1, C.x1 - 0.1, -1.95, Y2, 'r220');
}

// ------------------------------------------------------------------ 201 / 202 shells
function upRoomShells(sb) {
  const { b, M } = sb;
  for (const r of L.UP_ROOMS) {
    const zone = 'r' + r.id;
    sb.floor(zone, M.floorTile, r.x0, -11, r.x1, -2, Y2);
    const lights = [];
    for (const lx of [r.x0 + 2.6, r.x0 + 5.2, r.x0 + 7.8]) for (const lz of [-8.7, -4.6]) lights.push([lx, lz, 0.6, 1.2]);
    sb.ceiling(zone, r.x0, -11, r.x1, -2, C2, { lights });
    sb.wallZ(-11, -2, r.x0, 0.2, Y2 - 0.4, C2 + 0.1, [], { pos: [{ a: -11, b: -2, zone, mat: M.wall, y0: Y2 }] });
    sb.wallZ(-11, -2, r.x1, 0.2, Y2 - 0.4, C2 + 0.1, [], { neg: [{ a: -11, b: -2, zone, mat: M.wall, y0: Y2 }] });
    const accent = r.kind === 'art' ? M.artYellow : M.wallAccent;
    for (const [x0, z0, x1, z1] of [[r.x0 + 0.1, -10.87, r.x1 - 0.1, -10.85], [r.x0 + 0.1, -2.12, r.x1 - 0.1, -2.1]]) {
      b.box(accent, x0, Y2 + 0.1, z0, x1, Y2 + 0.92, z1, { zone, cast: false });
      b.box(M.woodMid, x0, Y2 + 0.92, z0 - 0.005, x1, Y2 + 0.98, z1 + 0.005, { zone, cast: false });
    }
    for (const x of [r.x0 + 0.1, r.x1 - 0.112]) {
      b.box(accent, x, Y2 + 0.1, -10.85, x + 0.012, Y2 + 0.92, -2.1, { zone, cast: false });
      b.box(M.woodMid, x - 0.005, Y2 + 0.92, -10.85, x + 0.017, Y2 + 0.98, -2.1, { zone, cast: false });
    }
    b.physics.addGroundFlat(r.x0 + 0.1, -10.9, r.x1 - 0.1, -1.95, Y2, zone);
  }
  // the music room has no interior yet; close its volume with a wall behind the door
  b.box(M.wall, L.MUSIC.x0, Y2, -2.4, L.MUSIC.x1, C2, -2.3, { zone: 'floor2' });
}

// ------------------------------------------------------------------ gym
function gym(sb) {
  const { b, M, T } = sb;
  const P = b.physics;
  const G = L.GYM;
  const zone = 'r210';
  const top = G.roof + 1.0;
  // slab (also the courtyard's ceiling) + wood floor + the court
  b.box(M.concrete, 33.85, Y2 - 0.4, 1.85, 60.3, Y2 - 0.12, 20.3, { zone: 'exterior' });
  b.box(M.apron, 34.15, Y2 - 0.12, 2.15, 59.85, Y2, 19.85, { zone, cast: false });
  const C = G.court;
  const court = new THREE.PlaneGeometry(C.x1 - C.x0, C.z1 - C.z0);
  court.rotateX(-Math.PI / 2);
  b.geom(M.court, court, new THREE.Matrix4().makeTranslation((C.x0 + C.x1) / 2, Y2 + 0.003, (C.z0 + C.z1) / 2), { zone, cast: false });
  P.addGroundFlat(34.15, 2.0, 59.85, 19.85, Y2, 'gym');

  // ---- walls
  const dOps = G.doors.map((x) => ({ a: x - 0.95, b: x + 0.95, y0: Y2, y1: Y2 + L.DOOR_H }));
  // north wall (z=2): hallway face below the roof, brick above it, gym face inside
  sb.wallX(33.85, 60.3, 2.0, 0.3, Y2 - 0.4, top, dOps, {
    neg: [
      { a: 34.0, b: 60, zone: 'floor2', mat: M.wall, y0: Y2, y1: C2 + 0.1 },
      { a: 33.85, b: 60.3, zone: 'exterior', mat: M.brick, y0: L.ROOF + 0.4 },
    ],
    pos: [{ a: 34.15, b: 59.85, zone, mat: M.gymWall, y0: Y2, y1: G.ceil + 0.05 }],
  });
  // west wall (x=34): brick above the main roof
  sb.wallZ(2.0, 20.3, 34.0, 0.3, Y2 - 0.4, top, [], {
    neg: [{ a: 2.0, b: 20.3, zone: 'exterior', mat: M.brick, y0: L.ROOF + 0.4 }],
    pos: [{ a: 2.0, b: 20.0, zone, mat: M.gymWall, y0: Y2, y1: G.ceil + 0.05 }],
  });
  // east wall (x=60) with high windows
  const eWin = [5.2, 9.0, 12.8, 16.6].map((c) => ({ a: c - 0.9, b: c + 0.9, y0: Y2 + 4.6, y1: Y2 + 6.3 }));
  sb.wallZ(2.0, 20.3, 60.15, 0.3, Y2 - 0.4, top, eWin, {
    neg: [{ a: 2.0, b: 20.0, zone, mat: M.gymWall, y0: Y2, y1: G.ceil + 0.05 }],
    pos: [{ a: 2.0, b: 20.3, zone: 'exterior', mat: M.brick, y0: Y2 - 0.4 }],
  });
  for (const w of eWin) sb.windowZ(zone, w.a, w.b, 60.0, w.y0, w.y1, -1, { blinds: false });
  // south wall (z=20) with high windows over the bleachers
  const sWin = [37.6, 42.0, 46.4, 50.8, 55.2].map((c) => ({ a: c - 1.0, b: c + 1.0, y0: Y2 + 4.6, y1: Y2 + 6.3 }));
  sb.wallX(33.85, 60.3, 20.15, 0.3, Y2 - 0.4, top, sWin, {
    neg: [{ a: 34.15, b: 59.85, zone, mat: M.gymWall, y0: Y2, y1: G.ceil + 0.05 }],
    pos: [{ a: 33.85, b: 60.3, zone: 'exterior', mat: M.brick, y0: Y2 - 0.4 }],
  });
  for (const w of sWin) sb.windowX(zone, w.a, w.b, 20.0, w.y0, w.y1, -1, { blinds: false });
  // navy + gold stripes around the gym
  const stripe = (mat, y0, y1) => {
    b.box(mat, 34.15, y0, 2.15, 59.85, y1, 2.162, { zone, cast: false });
    b.box(mat, 34.15, y0, 19.838, 59.85, y1, 19.85, { zone, cast: false });
    b.box(mat, 34.15, y0, 2.15, 34.162, y1, 19.85, { zone, cast: false });
    b.box(mat, 59.838, y0, 2.15, 59.85, y1, 19.85, { zone, cast: false });
  };
  stripe(M.gymStripe, Y2 + 2.5, Y2 + 2.9);
  stripe(M.gymGold, Y2 + 2.9, Y2 + 3.02);
  // base
  stripe(M.plasticBlack, Y2, Y2 + 0.12);
  // wall pads behind the baselines
  for (const x of [34.162, 59.79]) b.box(M.matBlue, x, Y2 + 0.15, 5.5, x + 0.048, Y2 + 2.1, 14.5, { zone });
  // ceiling: acoustic deck, trusses, high-bay lights
  b.box(M.ceiling, 34.15, G.ceil, 2.15, 59.85, G.ceil + 0.08, 19.85, { zone, cast: false });
  for (let x = 36.4; x < 59; x += 4.3) {
    b.box(M.metalGrey, x - 0.08, G.ceil - 0.5, 2.15, x + 0.08, G.ceil - 0.42, 19.85, { zone, cast: false });
    b.box(M.metalGrey, x - 0.08, G.ceil - 0.08, 2.15, x + 0.08, G.ceil, 19.85, { zone, cast: false });
    for (let z = 3.0; z < 19.6; z += 1.2) b.box(M.metalGrey, x - 0.02, G.ceil - 0.42, z - 0.02, x + 0.02, G.ceil - 0.08, z + 0.02, { zone, cast: false });
  }
  for (const lx of [38.5, 43.0, 47.5, 52.0, 56.5]) {
    for (const lz of [6.0, 13.0]) {
      b.box(M.metalDark, lx - 0.01, G.ceil - 1.1, lz - 0.01, lx + 0.01, G.ceil, lz + 0.01, { zone, cast: false });
      b.geom(M.metalDark, cylGeo(0.12, 0.42, 0.36, 18, true), new THREE.Matrix4().makeTranslation(lx, G.ceil - 1.25, lz), { zone, cast: false });
      b.geom(M.lampGlow, new THREE.CircleGeometry(0.4, 18).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(lx, G.ceil - 1.42, lz), { zone, cast: false });
      sb.lights.push({ x: lx, y: G.ceil - 1.5, z: lz, zone, warm: true });
    }
  }

  // ---- hoops (wall-mounted on the end walls)
  for (const rim of G.rims) {
    const dir = rim.dir; // +1: west hoop (faces +x), -1: east hoop
    const wallX = dir > 0 ? 34.15 : 59.85;
    const bbX = rim.x - dir * (0.381 - 0.0); // backboard face
    const bbFace = rim.x - dir * 0.381;
    const by0 = Y2 + 2.9, by1 = Y2 + 3.97;
    // backboard: glass + white border + shooter's square
    const t = 0.03;
    const x0 = Math.min(bbFace, bbFace - dir * t), x1 = Math.max(bbFace, bbFace - dir * t);
    b.box(M.glass, x0, by0, rim.z - 0.915, x1, by1, rim.z + 0.915, { zone, cast: false, receive: false });
    const fr = (z0, z1, y0, y1) => b.box(M.white, x0 - 0.004, y0, z0, x1 + 0.004, y1, z1, { zone, cast: false });
    fr(rim.z - 0.915, rim.z + 0.915, by1 - 0.05, by1);
    fr(rim.z - 0.915, rim.z + 0.915, by0, by0 + 0.05);
    fr(rim.z - 0.915, rim.z - 0.865, by0, by1);
    fr(rim.z + 0.865, rim.z + 0.915, by0, by1);
    const sq = (z0, z1, y0, y1) => b.box(M.white, x0 - 0.006, y0, z0, x1 + 0.006, y1, z1, { zone, cast: false });
    sq(rim.z - 0.305, rim.z + 0.305, Y2 + 3.05 + 0.15, Y2 + 3.05 + 0.2);
    sq(rim.z - 0.305, rim.z + 0.305, Y2 + 3.05, Y2 + 3.05 + 0.04);
    sq(rim.z - 0.305, rim.z - 0.265, Y2 + 3.05, Y2 + 3.25);
    sq(rim.z + 0.265, rim.z + 0.305, Y2 + 3.05, Y2 + 3.25);
    // bottom pad
    b.box(M.matBlue, x0 - 0.03, by0 - 0.06, rim.z - 0.94, x1 + 0.03, by0 + 0.02, rim.z + 0.94, { zone });
    // rim + bracket
    b.geom(M.rim, new THREE.TorusGeometry(0.2286, 0.011, 8, 32).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(rim.x, G.rimY, rim.z), { zone, cast: false });
    b.box(M.rim, Math.min(bbFace, rim.x - dir * 0.2), G.rimY - 0.06, rim.z - 0.08, Math.max(bbFace, rim.x - dir * 0.2), G.rimY + 0.01, rim.z + 0.08, { zone, cast: false });
    // wall arm truss
    const armY = Y2 + 3.55;
    const ax0 = Math.min(wallX, bbFace - dir * t), ax1 = Math.max(wallX, bbFace - dir * t);
    for (const dz of [-0.5, 0.5]) {
      b.box(M.metalDark, ax0, armY - 0.05, rim.z + dz - 0.05, ax1, armY + 0.05, rim.z + dz + 0.05, { zone });
      b.box(M.metalDark, ax0, armY + 0.55, rim.z + dz - 0.04, ax1, armY + 0.63, rim.z + dz + 0.04, { zone });
      for (let k = 0; k <= 4; k++) {
        const xx = ax0 + (ax1 - ax0) * (k / 4);
        b.box(M.metalDark, xx - 0.03, armY, rim.z + dz - 0.03, xx + 0.03, armY + 0.6, rim.z + dz + 0.03, { zone, cast: false });
      }
    }
    b.box(M.metalDark, ax0, armY - 0.05, rim.z - 0.55, ax0 + 0.08, armY + 0.63, rim.z + 0.55, { zone });
    b.box(M.metalDark, ax1 - 0.08, armY - 0.05, rim.z - 0.55, ax1, armY + 0.63, rim.z + 0.55, { zone });
    void bbX;
  }

  // ---- bleachers (dark blue, 5 tiers, walkable)
  const BL = G.bleachers;
  const depth = (BL.z1 - BL.z0) / BL.tiers;
  sb.bleacherSeats = [];
  for (let k = 0; k < BL.tiers; k++) {
    const z0 = BL.z0 + k * depth, z1 = BL.z0 + (k + 1) * depth;
    const h = Y2 + 0.4 * (k + 1);
    b.box(M.bleacher, BL.x0, Y2, z0, BL.x1, h - 0.06, z1 + (k === BL.tiers - 1 ? 0 : 0.001), { zone });
    b.box(M.bleacherSeat, BL.x0 - 0.02, h - 0.06, z0 + depth * 0.45, BL.x1 + 0.02, h, z1, { zone });
    b.box(M.bleacher, BL.x0, h - 0.07, z0, BL.x1, h - 0.04, z0 + depth * 0.45, { zone, cast: false });
    b.box(M.metalGrey, BL.x0, h - 0.07, z0 - 0.005, BL.x1, h - 0.02, z0 + 0.01, { zone, cast: false });
    P.addGroundFlat(BL.x0 + 0.02, z0, BL.x1 - 0.02, z1, h, 'bleacher');
    for (let x = BL.x0 + 0.45; x < BL.x1 - 0.3; x += 0.62) sb.bleacherSeats.push({ x, z: z0 + depth * 0.72, y: h - 0.42, seatH: 0.42, tier: k });
  }
  for (const x of [BL.x0, BL.x1]) {
    P.addCollider(x - 0.05, BL.z0 + depth, x + 0.05, BL.z1, Y2, Y2 + 2.0 + 1.0, 'bleacher');
    b.box(M.steel, x - 0.025, Y2, BL.z0 + depth, x + 0.025, Y2 + 0.4 * BL.tiers + 0.9, BL.z0 + depth + 0.05, { zone });
    b.box(M.steel, x - 0.025, Y2 + 0.4 * BL.tiers + 0.85, BL.z0 + depth, x + 0.025, Y2 + 0.4 * BL.tiers + 0.9, BL.z1, { zone, cast: false });
  }
  b.box(M.steel, BL.x0, Y2 + 0.4 * BL.tiers + 0.85, BL.z1 - 0.06, BL.x1, Y2 + 0.4 * BL.tiers + 0.9, BL.z1 - 0.02, { zone, cast: false });

  // ---- volleyball net across center court
  const nx = G.netX;
  for (const pz of [4.55, 15.45]) {
    b.geom(M.white, cylGeo(0.045, 0.045, 2.5, 12), new THREE.Matrix4().makeTranslation(nx, Y2 + 1.25, pz), { zone, collide: true });
    b.geom(M.matBlue, cylGeo(0.09, 0.09, 1.6, 12), new THREE.Matrix4().makeTranslation(nx, Y2 + 0.8, pz), { zone });
  }
  const net = new THREE.PlaneGeometry(10.9, 1.0);
  net.rotateY(Math.PI / 2);
  b.geom(M.volleyNet, net, new THREE.Matrix4().makeTranslation(nx, Y2 + 1.74, 10.0), { zone, cast: false });
  for (const az of [5.5, 14.5]) {
    for (let k = 0; k < 8; k++) b.box(k % 2 ? M.white : M.red, nx - 0.008, Y2 + 2.24 + k * 0.1, az - 0.008, nx + 0.008, Y2 + 2.34 + k * 0.1, az + 0.008, { zone, cast: false });
  }
  P.addCollider(nx - 0.04, 4.6, nx + 0.04, 15.4, Y2 + 1.2, Y2 + 2.3, 'net');

  // ---- coach's duffel bag (blue) by the north sideline
  const bag = G.bag;
  const bagGeo = new THREE.CapsuleGeometry(0.23, 0.55, 6, 14);
  bagGeo.rotateZ(Math.PI / 2);
  b.geom(M.duffel, bagGeo, new THREE.Matrix4().compose(new THREE.Vector3(bag.x, Y2 + 0.22, bag.z), new THREE.Quaternion(), new THREE.Vector3(1, 0.92, 1)), { zone });
  b.box(M.black, bag.x - 0.42, Y2 + 0.43, bag.z - 0.012, bag.x + 0.42, Y2 + 0.445, bag.z + 0.012, { zone, cast: false });
  for (const dx of [-0.14, 0.14]) {
    b.geom(M.black, new THREE.TorusGeometry(0.12, 0.012, 6, 16, Math.PI), new THREE.Matrix4().makeTranslation(bag.x + dx, Y2 + 0.44, bag.z), { zone, cast: false });
  }
  P.addCollider(bag.x - 0.55, bag.z - 0.25, bag.x + 0.55, bag.z + 0.25, Y2, Y2 + 0.45, 'bag');
  sb.interactables.push({ type: 'duffel', x: bag.x, y: Y2 + 0.4, z: bag.z, radius: 0.6, reach: 2.4, label: "Open Coach's duffel bag" });

  // ---- scoreboard, banners, wall words
  b.box(M.black, 44.6, Y2 + 4.2, 2.162, 49.4, Y2 + 6.0, 2.3, { zone });
  sb.picture(T.scoreboardTex, zone, 47.0, Y2 + 5.1, 2.301, 4.6, 1.72, 'pz', { rough: 0.4, emissive: 0.9 });
  sb.picture(T.owlsWallTex, zone, 47.0, Y2 + 3.55, 19.835, 7.0, 1.2, 'nz', { rough: 0.6, transparent: true });
  const banners = [['STATE CHAMPS', '2025', '#1c2d66'], ['CONFERENCE', '2024', '#7a1528'], ['VOLLEYBALL', '2023', '#1c2d66'], ['SPORTSMANSHIP', '2022', '#0f5132']];
  banners.forEach(([title, year, col], i) => {
    const x = i < 2 ? 34.17 : 59.83;
    const z = i % 2 ? 15.6 : 4.4;
    sb.picture(T.champBannerTex(title, year, col), zone, x, Y2 + 5.6, z, 1.2, 1.8, i < 2 ? 'px' : 'nx', { rough: 0.8, transparent: true });
  });
  b.box(M.black, 59.81, Y2 + 1.25, 2.95, 59.85, Y2 + 2.15, 3.65, { zone, cast: false });
  sb.picture(T.extraPosters.teamwork, zone, 59.805, Y2 + 1.7, 3.3, 0.62, 0.85, 'nx');
  // drinking fountain + bench along the north wall
  b.box(M.woodMid, 40.6, Y2 + 0.42, 2.25, 43.6, Y2 + 0.46, 2.65, { zone });
  for (const x of [40.8, 43.4]) b.box(M.metalDark, x - 0.03, Y2, 2.3, x + 0.03, Y2 + 0.42, 2.6, { zone });
  P.addCollider(40.6, 2.15, 43.6, 2.65, Y2, Y2 + 0.5, 'bench');
  sb.gymBench = [40.9, 41.6, 42.3, 43.0].map((x) => ({ x, z: 2.45, y: Y2, seatH: 0.46 }));

  // ---- roof + parapet
  b.box(M.concrete, 33.85, G.roof, 1.85, 60.3, G.roof + 0.4, 20.3, { zone: 'exterior' });
  const cap = (x0, z0, x1, z1) => b.box(M.concrete, x0, top, z0, x1, top + 0.12, z1, { zone: 'exterior', cast: false });
  cap(33.75, 1.75, 60.4, 2.15);
  cap(33.75, 19.95, 60.4, 20.4);
  cap(33.75, 1.75, 34.15, 20.4);
  cap(60.0, 1.75, 60.4, 20.4);
  b.box(M.metalGrey, 44, G.roof + 0.4, 9, 46.4, G.roof + 1.5, 10.8, { zone: 'exterior' });
  sb.picture(T.gymWordTex, 'exterior', 47, Y2 + 3.2, 20.31, 9.0, 1.3, 'pz', { rough: 0.6, transparent: true });
  sb.gym = { ...G };
}
