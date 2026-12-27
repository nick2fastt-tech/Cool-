// Every adjustable animation setting: what the 0-100 slider means physically,
// how it reads on screen, and where each running style starts.
import { clamp, mix } from './curves.js';

/** lo/hi are the real values at slider 0 and slider 100. */
export const CATEGORIES = [
  {
    id: 'arms', title: 'Arm swing',
    sliders: [
      { id: 'range', label: 'Arm Swing Range', lo: 40, hi: 150, unit: '°', hint: 'Total arc the arm travels, back to front' },
      { id: 'speed', label: 'Arm Swing Speed', lo: 0.6, hi: 2, unit: '× whip', digits: 2, hint: 'How hard the arm whips through each swing. It always stays on the stride' },
      { id: 'bend', label: 'Arm Bend', lo: 50, hi: 122, unit: '°', hint: 'Elbow bend: low is nearly straight, high is tightly folded' },
      { id: 'sync', label: 'Left/Right Arm Sync', lo: 12, hi: 0, unit: '% off beat', hint: 'How tightly both arms match the legs' },
    ],
    style: { label: 'Arm Movement Style', options: [['relaxed', 'Relaxed'], ['balanced', 'Balanced'], ['aggressive', 'Aggressive']] },
  },
  {
    id: 'knees', title: 'Knee lift',
    sliders: [
      { id: 'height', label: 'Knee Lift Height', lo: 36, hi: 108, unit: '°', hint: 'How high the thigh rises in front. 90° is level with the ground' },
      { id: 'drive', label: 'Knee Drive Speed', lo: 76, hi: 54, unit: '% of swing', hint: 'When the knee reaches the top. Earlier means a faster drive' },
      { id: 'recovery', label: 'Leg Recovery', lo: 82, hi: 139, unit: '° fold', hint: 'How tightly and quickly the heel folds up under the body' },
      { id: 'sync', label: 'Left/Right Knee Sync', lo: 30, hi: 0, unit: '% uneven', hint: 'How closely the right leg matches the left' },
    ],
    style: { label: 'Leg Movement Style', options: [['natural', 'Natural'], ['high', 'High Drive'], ['relaxed', 'Relaxed']] },
  },
  {
    id: 'head', title: 'Head',
    sliders: [
      { id: 'tilt', label: 'Head Tilt', lo: -20, hi: 20, unit: '°', signed: true, hint: 'Below 50 looks up, above 50 tucks the chin' },
      { id: 'stability', label: 'Head Stability', lo: 100, hi: 0, unit: '% wobble', hint: 'How well the head stays level while the body moves' },
      { id: 'rotation', label: 'Head Rotation', lo: 0, hi: 12, unit: '°', digits: 1, hint: 'Small side-to-side turn with each stride' },
      { id: 'bob', label: 'Head Bobbing', lo: 0, hi: 30, unit: ' mm', hint: 'Extra up-and-down nod on every step' },
    ],
  },
  {
    id: 'hips', title: 'Hips',
    sliders: [
      { id: 'rotation', label: 'Hip Rotation', lo: 0, hi: 22, unit: '°', digits: 1, hint: 'How far the hips turn with each stride' },
      { id: 'stability', label: 'Hip Stability', lo: 100, hi: 5, unit: '% sway', hint: 'How much the hips bounce and shift sideways' },
      { id: 'range', label: 'Hip Movement Range', lo: 0.3, hi: 1.7, unit: '×', digits: 2, hint: 'Overall size of every hip movement, including the drop to each side' },
      { id: 'drive', label: 'Hip Drive', lo: -2, hi: 9, unit: ' cm push', digits: 1, signed: true, hint: 'How far the pelvis pushes through behind you at toe-off' },
      { id: 'torso', label: 'Torso Connection', lo: 0, hi: 1.6, unit: '× counter', digits: 2, hint: 'How strongly the shoulders answer the hips' },
    ],
  },
];

export const categoryById = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

/** Slider position -> real value. */
export const toValue = (slider, v) => mix(slider.lo, slider.hi, clamp(v / 100));

export function describe(slider, v) {
  const real = toValue(slider, v);
  const text = real.toFixed(slider.digits ?? 0);
  const sign = slider.signed && Number(text) > 0 ? '+' : '';
  return `${sign}${Number(text) === 0 ? (0).toFixed(slider.digits ?? 0) : text}${slider.unit}`;
}

export const ANIMATION_TYPES = [
  { id: 'standard', name: 'Standard', blurb: 'Balanced technique. Natural arms, steady head, even stride.' },
  { id: 'power', name: 'Power', blurb: 'Explosive drive. High knees, big arms, long push-off.' },
  { id: 'smooth', name: 'Smooth', blurb: 'Relaxed and efficient. Quiet upper body, rolling legs.' },
];

/** Where each running style sets the sliders. */
export const TYPE_DEFAULTS = {
  standard: {
    arms: { range: 50, speed: 40, bend: 58, sync: 95, style: 'balanced' },
    knees: { height: 52, drive: 50, recovery: 62, sync: 96, style: 'natural' },
    head: { tilt: 50, stability: 85, rotation: 18, bob: 15 },
    hips: { rotation: 40, stability: 70, range: 50, drive: 40, torso: 55 },
  },
  power: {
    arms: { range: 76, speed: 68, bend: 66, sync: 98, style: 'aggressive' },
    knees: { height: 76, drive: 72, recovery: 78, sync: 98, style: 'high' },
    head: { tilt: 56, stability: 80, rotation: 14, bob: 20 },
    hips: { rotation: 62, stability: 58, range: 64, drive: 76, torso: 78 },
  },
  smooth: {
    arms: { range: 34, speed: 24, bend: 50, sync: 94, style: 'relaxed' },
    knees: { height: 42, drive: 40, recovery: 70, sync: 97, style: 'relaxed' },
    head: { tilt: 46, stability: 94, rotation: 10, bob: 8 },
    hips: { rotation: 46, stability: 86, range: 42, drive: 34, torso: 32 },
  },
};
