// School Life — game configuration (Demo V1.01)
// Everything a designer might want to tweak lives here.

export const GAME = {
  title: 'School Life',
  version: 'V1.01',
  versionLabel: 'Demo V1.01',
  school: 'School Life Academy',
};

// Rooms. 1st floor: 101-107 (+ bathrooms and the elevator). 2nd floor: 201 Art,
// 202 Spanish, the Gym and the Cafeteria. The Gym and Cafeteria have no number on
// their doors, so they use ids 210 / 220 inside the code.
export const ROOMS = {
  101: { id: 101, name: 'Math', sign: 'MATH', color: '#e4572e', floor: 1 },
  102: { id: 102, name: 'Auditorium', sign: 'AUDITORIUM', color: '#8e44ad', floor: 1 },
  103: { id: 103, name: 'Algebra I', sign: 'ALGEBRA I', color: '#2d7dd2', floor: 1 },
  104: { id: 104, name: 'Photosynthesis', sign: 'PHOTOSYNTHESIS', color: '#3bb273', floor: 1 },
  105: { id: 105, name: 'English', sign: 'ENGLISH', color: '#f2a541', floor: 1 },
  106: { id: 106, name: 'Library', sign: 'LIBRARY', color: '#c0392b', floor: 1 },
  107: { id: 107, name: 'Social Studies', sign: 'SOCIAL STUDIES', color: '#16a085', floor: 1 },
  201: { id: 201, name: 'Art', sign: 'ART', color: '#e84393', floor: 2 },
  202: { id: 202, name: 'Spanish', sign: 'SPANISH', color: '#d35400', floor: 2 },
  210: { id: 210, name: 'Gym', sign: 'GYM', color: '#1f4e9c', floor: 2, label: 'Gym', plate: 'GYM' },
  220: { id: 220, name: 'Cafeteria', sign: 'CAFETERIA', color: '#27ae60', floor: 2, label: 'Cafeteria', plate: 'CAFE' },
};

/** "Room 101", or "Gym" / "Cafeteria" for rooms without a number. */
export function roomLabel(id) {
  const r = ROOMS[id];
  if (!r) return '';
  return r.label || 'Room ' + r.id;
}

/** For sentences: "Room 101" or "the Gym". */
export function roomIn(id) {
  const r = ROOMS[id];
  if (!r) return '';
  return r.label ? 'the ' + r.label : 'Room ' + r.id;
}

/** Short form for the schedule chip: "Rm 101", "Gym", "Cafeteria". */
export function roomShort(id) {
  const r = ROOMS[id];
  if (!r) return '';
  return r.label || 'Rm ' + r.id;
}

// School day. The game clock starts at 8:00 AM when you press Play and goes up
// 1 minute every 60 seconds. Classes are 30 minutes with a 1-minute break,
// 5th period is a 60-minute lunch and 8th period is 45 minutes, so the day runs
// 8:00 AM - 12:52 PM. You're late if you're not in class 15 minutes after it
// starts (8:15 for 1st period). When 8th period ends the demo is over.
export const SCHEDULE = {
  startHour: 8,
  startMinute: 0,
  periodMinutes: [30, 30, 30, 30, 60, 30, 30, 45],
  passingMinutes: 1,
  lateAfterMinutes: 15,
  realSecondsPerGameMinute: 60,
  lunchPeriod: 5,
  announcementsPeriod: 2,
  announcementsAt: { hour: 8, minute: 45 },
};

// Each grade's 8 classes: [class, room]. Lunch is always 5th period.
export const GRADES = [6, 7, 8, 9];

export const GRADE_SCHEDULES = {
  6: [
    ['Homeroom', 101], ['English', 105], ['Math', 101], ['Photosynthesis', 104],
    ['Lunch', 220], ['Gym', 210], ['Art', 201], ['Library', 106],
  ],
  7: [
    ['Homeroom', 103], ['Math', 101], ['English', 105], ['Social Studies', 107],
    ['Lunch', 220], ['Photosynthesis', 104], ['Gym', 210], ['Auditorium', 102],
  ],
  8: [
    ['Homeroom', 104], ['Algebra I', 103], ['Spanish', 202], ['English', 105],
    ['Lunch', 220], ['Social Studies', 107], ['Gym', 210], ['Library', 106],
  ],
  9: [
    ['Homeroom', 105], ['Algebra I', 103], ['Photosynthesis', 104], ['English', 105],
    ['Lunch', 220], ['Spanish', 202], ['Art', 201], ['Gym', 210],
  ],
};

// People. Heights: 5'7", 5'9", 5'11" (male) and 5'1", 5'3", 5'5" (female).
export const BODY = {
  male: { label: 'Male', height: 1.753, heightLabel: '5\'9"', heights: [[1.702, '5\'7"'], [1.753, '5\'9"'], [1.803, '5\'11"']] },
  female: { label: 'Female', height: 1.6, heightLabel: '5\'3"', heights: [[1.549, '5\'1"'], [1.6, '5\'3"'], [1.651, '5\'5"']] },
};

export const LOOK = {
  skins: [
    ['Porcelain', 0xf7d9c4], ['Fair', 0xefc4a4], ['Light', 0xe2ad85], ['Medium', 0xc98e62],
    ['Tan', 0xae7148], ['Brown', 0x8c5534], ['Dark Brown', 0x6a3d22], ['Deep', 0x4a2a17],
  ],
  hairColors: [
    ['Black', 0x17120f], ['Dark Brown', 0x2f2117], ['Brown', 0x5a3a22], ['Light Brown', 0x8a5b35],
    ['Auburn', 0x7b3416], ['Blonde', 0xc59c5c],
  ],
  eyeColors: [
    ['Brown', 0x5b3a1f], ['Dark Brown', 0x34200f], ['Hazel', 0x86672e], ['Green', 0x4b7a3c],
    ['Blue', 0x3d6ea8], ['Grey', 0x7b8794],
  ],
  hairStyles: {
    male: [['crop', 'Classic Crop'], ['buzz', 'Buzz Cut'], ['fade', 'Fade + Curls'], ['afro', 'Afro'], ['twists', 'Twists']],
    female: [['long', 'Long & Straight'], ['ponytail', 'Ponytail'], ['bun', 'Top Bun'], ['braids', 'Box Braids'], ['puffs', 'Afro Puffs']],
  },
  bodyTypes: [['slim', 'Slim'], ['average', 'Average'], ['broad', 'Broad']],
  tops: [['tee', 'White T-Shirt'], ['tank', 'Tank Top'], ['fleece', 'Grey Tech Fleece']],
  bottoms: [['jeans', 'Jeans'], ['shorts', 'Black Shorts'], ['joggers', 'Grey Tech Fleece Joggers']],
};

export const COLORS = {
  hair: 0x5a3a22,
  shirt: 0xf4f4f2,
  tank: 0xf2f2ef,
  fleece: 0x8a8f96,
  fleeceDark: 0x5f646b,
  jeans: 0x34527a,
  shorts: 0x18191c,
  shoes: 0x161616,
};

/** The look a new player starts with (you can change it with the Character button). */
export function defaultLook(gender = 'male') {
  const f = gender === 'female';
  return {
    gender: f ? 'female' : 'male',
    skin: 2,
    hair: f ? 'long' : 'crop',
    hairColor: 2,
    eyes: 0,
    body: 'average',
    height: 1,
    top: 'tee',
    bottom: 'jeans',
  };
}

// Lunch menu (one per school day, Mon-Fri). The morning announcements read it out.
export const LUNCH_MENUS = [
  { short: 'Pepperoni pizza, corn & apple slices', full: 'pepperoni pizza, buttered corn, apple slices and chocolate milk', main: 'pepperoni pizza', items: ['pizza', 'corn', 'apple', 'choc'] },
  { short: 'Chicken nuggets, fries & green beans', full: 'crispy chicken nuggets with fries, green beans and an orange', main: 'chicken nuggets', items: ['nugget', 'fries', 'green', 'apple'] },
  { short: 'Spaghetti & meatballs, garlic bread', full: 'spaghetti and meatballs with garlic bread and a side salad', main: 'spaghetti and meatballs', items: ['pasta', 'sauce', 'green', 'milk'] },
  { short: 'Chicken tacos, rice & black beans', full: 'chicken tacos with Spanish rice, black beans and a fruit cup', main: 'chicken tacos', items: ['nugget', 'corn', 'green', 'apple'] },
  { short: 'Cheeseburgers, tater tots & carrots', full: 'cheeseburgers with tater tots, baby carrots and milk', main: 'cheeseburgers', items: ['nugget', 'fries', 'pizza', 'milk'] },
];

export function lunchFor(day) {
  return LUNCH_MENUS[(Math.max(1, day) - 1) % LUNCH_MENUS.length];
}

// Settings (saved per account). Graphics: High or Max. Students: 7-35 in your class.
export const SETTINGS_DEFAULT = { graphics: 'max', students: 11, voice: true, music: true };
export const STUDENTS_MIN = 7;
export const STUDENTS_MAX = 35;

// Welcome email / letter content. Used by both the server and the in-game letter.
export const WELCOME = {
  subject: 'Welcome to School Life! \u{1F392}',
  intro: 'I hope you enjoy this game!',
  features: [
    'Pick 6th, 7th, 8th or 9th grade. Every class teaches what your grade learns',
    '8 periods from 8:00 AM to 12:52 PM: 30-minute classes, a 60-minute lunch (5th period) and a 45-minute 8th period',
    'The clock goes up 1 minute every minute. Get to class within 15 minutes or you\'re late!',
    'Real classwork: warm-ups, worksheets you draw on, and teachers who check your answers',
    'A chat (top left) where classmates and teachers talk back',
    'Morning announcements at 8:45 with today\'s lunch menu',
    '1st floor: 101 Math, 102 Auditorium, 103 Algebra I, 104 Photosynthesis, 105 English, 106 Library (15 real books to read), 107 Social Studies, bathrooms and an elevator',
    '2nd floor: a big gym with basketball and volleyball, the cafeteria, 201 Art and 202 Spanish',
    'Make your own character: hair, skin tone, eyes, body type, height and outfits',
    'Your progress saves to your account',
  ],
  comingSoon: 'Coming soon: fitness equipment in the gym, more grades and more.',
  signoff: 'See you in class!\n— The School Life Team',
};

// Optional: send the welcome email straight from the game with EmailJS
// (works on static hosting like GitHub Pages, no server needed). See README.
// When the game is served by server/index.js, the server sends the email instead.
export const EMAIL_CONFIG = {
  emailjs: { serviceId: '', templateId: '', publicKey: '' },
};
