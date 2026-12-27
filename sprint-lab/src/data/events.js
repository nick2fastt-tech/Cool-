// The race distances. pace: share of top speed a sprinter can hold over the
// distance. burn: energy a 50-stamina runner spends each second at 5.0 cadence.
export const EVENTS = [
  { id: '60m', metres: 60, pace: 1, burn: 6, splits: [10, 30] },
  { id: '100m', metres: 100, pace: 1, burn: 5.6, splits: [10, 30, 60] },
  { id: '150m', metres: 150, pace: 0.975, burn: 4.7, splits: [50, 100] },
  { id: '200m', metres: 200, pace: 0.945, burn: 4.05, splits: [50, 100, 150] },
  { id: '300m', metres: 300, pace: 0.87, burn: 2.85, splits: [100, 200] },
  { id: '400m', metres: 400, pace: 0.82, burn: 2.12, splits: [100, 200, 300] },
];
export const eventById = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
