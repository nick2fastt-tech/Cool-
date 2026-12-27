// Body types. Everyone starts at 5'10"; the legendary bodies are won by racing.
// legs: leg length against the standard body. scale: overall size.
// speed / launch: multipliers on top speed and on how long it takes to build.
import { REST } from '../character/rig.js';

const MODEL_HEIGHT = 1.8; // metres, as sculpted
const size = (metres) => metres / MODEL_HEIGHT;

export const BODIES = [
  { id: 'classic', name: 'Classic', rarity: 'Common', scale: size(1.778), legs: 1, speed: 1, launch: 1, wins: 0, blurb: 'The all-round sprinter. No strengths, no weaknesses.' },
  { id: 'long', name: 'Long legs', rarity: 'Legendary', scale: size(1.778), legs: 1.1, speed: 1.02, launch: 1, wins: 1, blurb: 'A bigger stride for every tap. 2% more top speed.' },
  { id: 'tall', name: 'Tall build', rarity: 'Legendary', scale: size(1.956), legs: 1, speed: 1.035, launch: 1.12, wins: 3, blurb: '3.5% more top speed, but slower out of the blocks.' },
];
export const bodyById = Object.fromEntries(BODIES.map((b) => [b.id, b]));

/** Standing height in feet and inches, measured from the real proportions. */
export function heightOf(body) {
  const metres = (MODEL_HEIGHT + REST.hip[1] * (body.legs - 1)) * body.scale;
  const inches = Math.round(metres / 0.0254);
  return `${Math.floor(inches / 12)}'${inches % 12}"`;
}
