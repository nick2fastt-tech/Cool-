// Everything a player can wear, and the ready-made kits.
export const SKIN_TONES = ['#f0c8a4', '#e0ac86', '#c98f62', '#ad7348', '#8a5534', '#714226', '#5b3420', '#442617'];
export const KIT_COLORS = ['#ffffff', '#c9ccd4', '#17181d', '#e5162b', '#ff5a1f', '#ffd21f', '#b6f21c', '#0f9d58', '#19c3c9', '#1f7fe0', '#1b2a6b', '#7a3ff0', '#ff4fa0'];
export const HAIR_COLORS = ['#15100d', '#3a2316', '#6d4526', '#b98a4a', '#e2c98a', '#9a2f1c', '#c9ccd4', '#1f7fe0'];

const opt = (...pairs) => pairs.map(([id, name]) => ({ id, name }));
export const OPTIONS = {
  top: opt(['singlet', 'Singlet'], ['suit', 'Speed suit'], ['tee', 'Tee'], ['long', 'Long sleeve']),
  bottom: opt(['shorts', 'Loose shorts'], ['half', 'Half tights'], ['full', 'Full tights']),
  design: opt(['solid', 'Solid'], ['contour', 'Contour'], ['panel', 'Side panel'], ['sash', 'Sash'], ['chevron', 'Chevron'], ['hoops', 'Hoops'], ['split', 'Split'], ['halftone', 'Halftone']),
  socks: opt(['none', 'No-show'], ['ankle', 'Ankle'], ['crew', 'Crew'], ['knee', 'Knee-high']),
  shoes: opt(['spikes', 'Sprint spikes'], ['super', 'Super spikes'], ['trainer', 'Trainers']),
  hair: opt(['bald', 'Bald'], ['buzz', 'Buzz cut'], ['hightop', 'High top'], ['afro', 'Afro'], ['locs', 'Locs']),
};

const kit = (id, name, top, bottom, design, shirtColor, shortsColor, accentColor, socks, sockColor, shoes, shoeColor, shoeAccent, headbandColor = accentColor) => ({
  id, name, wear: { top, bottom, design, shirtColor, shortsColor, accentColor, socks, sockColor, shoes, shoeColor, shoeAccent, headbandColor },
});
export const KITS = [
  kit('azure', 'Azure Line', 'suit', 'half', 'contour', '#1f7fe0', '#1f7fe0', '#ffffff', 'ankle', '#ffffff', 'spikes', '#1f7fe0', '#ffffff'),
  kit('gold', 'Gold Rush', 'singlet', 'shorts', 'chevron', '#ffd21f', '#0f9d58', '#17181d', 'ankle', '#ffffff', 'super', '#ff5a1f', '#17181d', '#0f9d58'),
  kit('redline', 'Redline', 'singlet', 'shorts', 'sash', '#e5162b', '#17181d', '#ffffff', 'crew', '#ffffff', 'spikes', '#ffffff', '#e5162b', '#e5162b'),
  kit('midnight', 'Midnight', 'long', 'full', 'panel', '#17181d', '#17181d', '#e5162b', 'none', '#17181d', 'super', '#e5162b', '#ffffff'),
  kit('volt', 'Volt', 'tee', 'half', 'panel', '#b6f21c', '#17181d', '#17181d', 'crew', '#17181d', 'super', '#b6f21c', '#17181d', '#17181d'),
  kit('anchor', 'Anchor Leg', 'singlet', 'half', 'hoops', '#1b2a6b', '#1b2a6b', '#ffffff', 'knee', '#e5162b', 'spikes', '#e5162b', '#ffffff', '#e5162b'),
  kit('sunset', 'Sunset', 'suit', 'half', 'halftone', '#ff5a1f', '#ff5a1f', '#7a3ff0', 'ankle', '#17181d', 'trainer', '#17181d', '#ff5a1f'),
  kit('split', 'Photo Finish', 'tee', 'shorts', 'split', '#ffffff', '#ffffff', '#17181d', 'crew', '#ffffff', 'trainer', '#ffffff', '#e5162b', '#e5162b'),
];
const wear = (id) => KITS.find((k) => k.id === id).wear;

/** Starting look of each of the three builds. */
export const DEFAULT_LOOKS = [
  { skin: '#8a5534', hair: 'bald', hairColor: '#15100d', headband: false, ...wear('azure') },
  { skin: '#5b3420', hair: 'hightop', hairColor: '#15100d', headband: true, ...wear('gold') },
  { skin: '#c98f62', hair: 'buzz', hairColor: '#3a2316', headband: false, ...wear('redline') },
];
