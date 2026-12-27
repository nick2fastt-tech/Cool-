// The race distances. pace: share of top speed a sprinter can hold over the
// distance; fade: how much of it is lost by the line; bend: metres run on the
// curve, from the event's real starting position on a 400 m track.
export const EVENTS = [
  { id: '60m', metres: 60, pace: 1, fade: 0, bend: 0, startsOn: 'straight', splits: [10, 30] },
  { id: '100m', metres: 100, pace: 1, fade: 0.03, bend: 0, startsOn: 'straight', splits: [10, 30, 60] },
  { id: '150m', metres: 150, pace: 0.985, fade: 0.06, bend: 50, startsOn: 'bend', splits: [50, 100] },
  { id: '200m', metres: 200, pace: 0.975, fade: 0.08, bend: 100, startsOn: 'bend', splits: [50, 100, 150] },
  { id: '300m', metres: 300, pace: 0.94, fade: 0.12, bend: 100, startsOn: 'back straight', splits: [100, 200] },
  { id: '400m', metres: 400, pace: 0.9, fade: 0.15, bend: 200, startsOn: 'bend', splits: [100, 200, 300] },
];
export const eventById = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
