// School floor plan (meters). +X = east, -Z = north, +Z = south (front entrance).
//
// 1st floor (y = 0)
//  North:  [101 Math] [103 Algebra I] ...... [105 English][107 Social St.][Elev]
//  ===================== main corridor (z -2..2) ==========================
//  South:  [102 Auditorium] [Lobby + stairs] [104 Photosynthesis][106 Library][Boys|Girls]
//                                              [courtyard]         [Principal]
// 2nd floor (y = 4)
//  North:  [Cafeteria .........] [201 Art][202 Spanish][Music - soon][Elev]
//  ===================== upstairs corridor (z -2..2) ======================
//  South:  [auditorium roof] [balcony over the lobby] [........ GYM .........]

export const FLOOR2_Y = 4.0;
export const CEIL = 3.4; // standard 1st floor ceiling
export const ROOF = 7.4; // underside of the main roof
export const CEIL2 = 7.32; // 2nd floor ceilings
export const BUILDING = { x0: 0, x1: 60, z0: -11, z1: 20 };
export const CORRIDOR = { x0: 0, x1: 60, z0: -2, z1: 2 };

export const NORTH_ROOMS = [
  { id: 101, x0: 2, x1: 12, door: 10.6, board: 'chalk' },
  { id: 103, x0: 14, x1: 24, door: 22.6, board: 'white' },
  { id: 105, x0: 36, x1: 46, door: 44.6, board: 'chalk' },
  { id: 107, x0: 46, x1: 56, door: 54.6, board: 'white' },
];

// 2nd floor rooms on the north side
export const UP_ROOMS = [
  { id: 201, x0: 24, x1: 34, door: 32.6, kind: 'art' },
  { id: 202, x0: 36, x1: 46, door: 44.6, kind: 'class', board: 'white' },
];
export const CAF = { id: 220, x0: 2, x1: 22, z0: -11, z1: -2, door: 12.0 };
export const MUSIC = { x0: 46, x1: 56, door: 54.6 }; // locked "coming soon" room upstairs

export const AUD = { id: 102, x0: 0, x1: 18, z0: 2, z1: 20, door: 9.0, ceil: 7.0, backAisleZ: 4.0, slopeZ1: 14.0, frontY: -1.0, stageZ: 15.6, stageY: 0 };
export const LOBBY = { x0: 20, x1: 32, z0: 2, z1: 20, stairX0: 20.1, stairX1: 22.3, stairZTop: 5.8, stairZBot: 13.0, balconyZ: 5.8 };
export const SCI = { id: 104, x0: 34, x1: 44, z0: 2, z1: 11, door: 35.5 };
export const LIB = { id: 106, x0: 46, x1: 60, z0: 2, z1: 20, door: 49.5, ceil: CEIL };
export const OFFICE = { x0: 54, x1: 60, z0: 15, z1: 20, doorZ: 16.9 };
export const COURTYARD = { x0: 34, x1: 44, z0: 11, z1: 20 };
// Bathrooms: down the hall on the right (south side, east end). Boys 52-56, girls 56-60.
export const BATH = { x0: 52, x1: 60, z0: 2, z1: 7, mid: 56, boysDoor: 52.75, girlsDoor: 59.25 };
// Elevator at the east end of the hall (north side), same spot on both floors.
export const ELEV = { x0: 56.3, x1: 59.7, z0: -5.0, z1: -2.0, doorX: 58.0, doorW: 1.1, inX0: 56.5, inX1: 59.5, inZ0: -4.8, inZ1: -2.1 };
// The gym: upstairs over the science room, courtyard and library. 7 m ceiling.
export const GYM = {
  id: 210, x0: 34, x1: 60, z0: 2, z1: 20, ceil: FLOOR2_Y + 7.0, roof: FLOOR2_Y + 7.4,
  doors: [38.0, 56.0],
  court: { x0: 35.7, x1: 58.3, z0: 3.6, z1: 16.4 },
  rimY: FLOOR2_Y + 3.05,
  rims: [{ x: 37.30, z: 10.0, dir: 1 }, { x: 56.70, z: 10.0, dir: -1 }],
  bleachers: { x0: 36.0, x1: 58.0, z0: 16.95, z1: 19.85, tiers: 5 },
  netX: 47.0,
  bag: { x: 47.0, z: 3.25 },
};

export const DOOR_W = 0.95;
export const DOOR_H = 2.15;

export const SPAWN = { x: 26, z: 16.5, yaw: 0 }; // yaw 0 = facing -Z (north, toward the corridor)

const Y2 = FLOOR2_Y;

/** Door definitions used by the world builder, NPC routes and interactions. */
export const DOORS = [
  ...NORTH_ROOMS.map((r) => ({ id: 'd' + r.id, room: r.id, axis: 'x', x: r.door, z: -2, y: 0, w: DOOR_W, into: -1, hinge: 'max' })),
  { id: 'd102', room: 102, axis: 'x', x: AUD.door, z: 2, y: 0, w: 1.9, into: 1, double: true },
  { id: 'd104', room: 104, axis: 'x', x: SCI.door, z: 2, y: 0, w: DOOR_W, into: 1, hinge: 'min' },
  { id: 'd106', room: 106, axis: 'x', x: LIB.door, z: 2, y: 0, w: 1.9, into: 1, double: true },
  { id: 'dBoys', room: 'bathB', axis: 'x', x: BATH.boysDoor, z: 2, y: 0, w: DOOR_W, into: 1, hinge: 'min', sign: 'boys' },
  { id: 'dGirls', room: 'bathG', axis: 'x', x: BATH.girlsDoor, z: 2, y: 0, w: DOOR_W, into: 1, hinge: 'max', sign: 'girls' },
  { id: 'dOffice', room: 'office', axis: 'z', x: OFFICE.x0, z: OFFICE.doorZ, y: 0, w: DOOR_W, into: 1, hinge: 'min', locked: 'office' },
  // 2nd floor
  ...UP_ROOMS.map((r) => ({ id: 'd' + r.id, room: r.id, axis: 'x', x: r.door, z: -2, y: Y2, w: DOOR_W, into: -1, hinge: 'max' })),
  { id: 'd220', room: 220, axis: 'x', x: CAF.door, z: -2, y: Y2, w: 1.9, into: -1, double: true },
  { id: 'dMusic', room: 'music', axis: 'x', x: MUSIC.door, z: -2, y: Y2, w: DOOR_W, into: -1, hinge: 'max', locked: 'soon' },
  { id: 'd210', room: 210, axis: 'x', x: GYM.doors[0], z: 2, y: Y2, w: 1.9, into: 1, double: true },
  { id: 'd210b', room: 210, axis: 'x', x: GYM.doors[1], z: 2, y: Y2, w: 1.9, into: 1, double: true, alt: true },
  // exits (locked in the demo)
  { id: 'dFront', room: 'front', axis: 'x', x: 26, z: 20.15, y: 0, w: 2.8, into: 1, double: true, locked: 'exit', glass: true },
  { id: 'dWest', room: 'exit', axis: 'z', x: -0.15, z: 0, y: 0, w: 1.8, into: -1, double: true, locked: 'exit' },
  { id: 'dEast', room: 'exit', axis: 'z', x: 60.15, z: 0, y: 0, w: 1.8, into: 1, double: true, locked: 'exit' },
];

export function doorFor(roomId) {
  return DOORS.find((d) => d.room === roomId && !d.alt);
}

/** Point just outside (corridor side) and inside a room's door. */
export function doorPoints(roomId, spec = null) {
  const d = spec || doorFor(roomId);
  const y = d.y || 0;
  if (d.axis === 'x') {
    const s = Math.sign(d.z) || 1; // north doors at z=-2 (s=-1), south doors at z=2 (s=1)
    return { out: { x: d.x, z: d.z - s * 0.85, y }, in: { x: d.x, z: d.z + s * 0.95, y } };
  }
  return { out: { x: d.x - d.into * 0.9, z: d.z, y }, in: { x: d.x + d.into * 0.9, z: d.z, y } };
}

/** Which named area a point is in. */
export function zoneAt(x, y, z) {
  if (x > ELEV.inX0 - 0.05 && x < ELEV.inX1 + 0.05 && z > ELEV.z0 && z < ELEV.inZ1 + 0.02) return 'elev';
  if (y > 3.0) {
    if (z < -2.1 && z > -11) {
      if (x > CAF.x0 && x < CAF.x1) return 'r220';
      for (const r of UP_ROOMS) if (x > r.x0 && x < r.x1) return 'r' + r.id;
      return 'exterior';
    }
    if (x > GYM.x0 && x < GYM.x1 && z > 2.1 && z < GYM.z1) return 'r210';
    if (x >= CORRIDOR.x0 && x <= CORRIDOR.x1 && z >= -2.1 && z <= 2.1) return 'floor2';
    if (x > LOBBY.x0 && x < LOBBY.x1 && z > 2.0 && z <= LOBBY.balconyZ + 0.05) return 'floor2';
    if (x > LOBBY.x0 && x < LOBBY.x1 && z > 2.0 && z < LOBBY.z1) return 'lobby';
    return 'exterior';
  }
  for (const r of NORTH_ROOMS) if (x > r.x0 && x < r.x1 && z < -2.1 && z > -11) return 'r' + r.id;
  if (x > AUD.x0 && x < AUD.x1 && z > 2.1 && z < AUD.z1) return 'r102';
  if (x > SCI.x0 && x < SCI.x1 && z > 2.1 && z < SCI.z1) return 'r104';
  if (x > BATH.x0 && x < BATH.x1 && z > 2.1 && z < BATH.z1) return x < BATH.mid ? 'bathB' : 'bathG';
  if (x > LIB.x0 && x < LIB.x1 && z > 2.1 && z < LIB.z1) return x > OFFICE.x0 && z > OFFICE.z0 ? 'office' : 'r106';
  if (x > LOBBY.x0 && x < LOBBY.x1 && z > 2.0 && z < LOBBY.z1) return 'lobby';
  if (x >= CORRIDOR.x0 && x <= CORRIDOR.x1 && z >= -2.1 && z <= 2.1) return 'corridor';
  return 'exterior';
}

export function roomOfZone(zone) {
  if (zone && zone[0] === 'r') return Number(zone.slice(1));
  return null;
}

/** The hallway zone outside a room's door ('corridor' downstairs, 'floor2' upstairs). */
export function hallOf(zone) {
  if (zone === 'r201' || zone === 'r202' || zone === 'r210' || zone === 'r220' || zone === 'floor2') return 'floor2';
  return 'corridor';
}

/** The room zone a door leads into (null for exits / locked rooms without an inside). */
export function doorZone(d) {
  const r = d.room;
  if (typeof r === 'number') return 'r' + r;
  if (r === 'bathB' || r === 'bathG') return r;
  if (r === 'office') return 'r106';
  return null;
}

/** Room zones (rooms you can be in). */
export const ROOM_ZONES = ['r101', 'r102', 'r103', 'r104', 'r105', 'r106', 'r107', 'r201', 'r202', 'r210', 'r220', 'bathB', 'bathG'];
