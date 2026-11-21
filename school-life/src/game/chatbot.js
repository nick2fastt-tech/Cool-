// Chat replies for classmates and teachers. Works offline: every person has a personality
// and knows what's going on (time, class, lunch menu, where things are in the school).

const PERSONAS = [
  { kind: 'friendly', hi: ['Hey {me}!', 'Hi {me}! 😊', 'Heyyy, what\'s up?'], fav: { subject: 'English', food: 'pizza', sport: 'volleyball', color: 'purple', music: 'pop', game: 'Minecraft' } },
  { kind: 'sporty', hi: ['Yo {me}!', 'What\'s good?', 'Ayy {me}!'], fav: { subject: 'Gym', food: 'chicken nuggets', sport: 'basketball', color: 'red', music: 'hip-hop', game: 'NBA 2K' } },
  { kind: 'nerdy', hi: ['Oh, hi {me}!', 'Hello! Did you finish the warm-up?', 'Hey! Fun fact: honey never spoils.'], fav: { subject: 'Science', food: 'spaghetti', sport: 'chess', color: 'blue', music: 'video game music', game: 'Zelda' } },
  { kind: 'funny', hi: ['Heyyy it\'s {me}!', 'Sup {me} 😎', 'Oh look who it is!'], fav: { subject: 'lunch, obviously', food: 'tacos', sport: 'dodgeball', color: 'green', music: 'whatever is on the radio', game: 'Fortnite' } },
  { kind: 'shy', hi: ['Oh... hi.', 'Hi {me}.', 'Hey :)'], fav: { subject: 'Art', food: 'apple slices', sport: 'swimming', color: 'yellow', music: 'lo-fi', game: 'Animal Crossing' } },
  { kind: 'chill', hi: ['Hey hey.', 'Sup {me}.', 'Yo.'], fav: { subject: 'Social Studies', food: 'cheeseburgers', sport: 'skateboarding', color: 'black', music: 'R&B', game: 'Rocket League' } },
];

const JOKES = [
  'Why did the student eat his homework? The teacher said it was a piece of cake! 😂',
  'Why was the math book sad? It had too many problems.',
  'What do you call a sleeping dinosaur? A dino-snore!',
  'Why did the music teacher need a ladder? To reach the high notes.',
  'What\'s a math teacher\'s favorite dessert? Pi!',
  'Why don\'t skeletons fight each other? They don\'t have the guts.',
];

const PLACES = [
  [/\b(bath ?room|restroom|toilet|washroom)\b/, 'The bathrooms are down the hall on the right, past the library. Boys and girls are next to each other.'],
  [/\b(gym|gymnasium)\b/, 'The gym is upstairs. Take the big stairs in the lobby (or the elevator at the end of the hall) and it\'s on the right.'],
  [/\b(lunch ?room|cafeteria|cafe)\b/, 'The cafeteria is upstairs, on the left when you get to the top of the stairs.'],
  [/\blibrary\b/, 'The library is Room 106, downstairs on the south side of the hall.'],
  [/\belevator\b/, 'The elevator is at the very end of the downstairs hall, next to Room 107.'],
  [/\b(office|principal)\b/, 'The principal\'s office is inside the library. You can\'t go in though!'],
  [/\b(auditorium|stage)\b/, 'The auditorium is Room 102, at the west end of the hall.'],
  [/\bart\b/, 'Art is Room 201, upstairs.'],
  [/\bspanish\b/, 'Spanish is Room 202, upstairs next to Art.'],
  [/\b(stairs|upstairs)\b/, 'The big stairs are in the lobby, right by the front doors.'],
  [/\b(fountain|water)\b/, 'There\'s a water fountain in the hall near the trophy case, and one upstairs.'],
];

const pick = (a) => a[(Math.random() * a.length) | 0];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Reply from `who` to the player's message.
 * ctx: { me, grade, cls, where, next, time, lunch, inClass, teacherName, isTeacher, subject, qa }
 */
export function reply(who, text, ctx) {
  const t = text.toLowerCase().replace(/[’`]/g, "'").trim();
  const me = ctx.me || 'friend';
  const P = PERSONAS[(who.persona || 0) % PERSONAS.length];
  const f = (s) => s.replace(/\{me\}/g, me);
  if (who.teacher) return teacherReply(who, t, ctx);
  // "hi! what's for lunch?" -> answer the question (with a hello)
  const greet = /^(hi|hey|hello|yo|sup|hola|howdy|good morning)\b[\s!,.]*/.exec(t);
  if (greet && t.length > greet[0].length + 3) {
    const rest = studentReply(who, P, f, t.slice(greet[0].length), ctx, me);
    if (rest) return pick(['Hey! ', 'Hi! ', 'Yo! ', '']) + rest;
  }
  return studentReply(who, P, f, t, ctx, me) || pick(['For real?', 'Haha same.', 'That\'s cool. What\'s your favorite class?', 'Facts.', 'Okay okay, I see you.', 'Wait, really? Tell me more.', 'Nice! 😄', 'I feel that.']);
}

function studentReply(who, P, f, t, ctx, me) {

  if (/\b(stupid|dumb|idiot|shut up|hate you|ugly|loser|trash)\b/.test(t)) return pick(['Whoa, that\'s not nice.', 'Hey, let\'s keep it friendly, okay?', 'Uh... rude. 😐', 'Not cool. We\'re supposed to be kind here.']);
  if (/^(hi|hey|hello|yo|sup|wassup|what'?s up|whats up|hola|howdy|good morning|gm)\b/.test(t)) return f(pick(P.hi));
  if (/how (are|r) (you|u)|how'?s it going|you good|how you doing|wyd|what are you doing/.test(t)) {
    return pick(['I\'m good! Kinda tired though. You?', 'Pretty good! Just trying to survive ' + (ctx.cls || 'class') + ' 😅', 'Great! Lunch is my favorite part of the day though.', 'Good! How about you?', 'Doing fine. This clock is SO slow today.']);
  }
  if (/what'?s your name|who are you|your name/.test(t)) return pick([`I'm ${who.name}!`, `${who.name}. We sit in the same classes, remember? 😂`, `It's ${who.name}!`]);
  if (/what grade|how old/.test(t)) return `${ctx.grade}th grade, same as you!`;
  if (/(what|which) (class|period)|what'?s next|where (are|do) we (go|have)|next class/.test(t)) {
    if (ctx.next) return `Next we have ${ctx.next.cls} in ${ctx.next.where}.`;
    return `Right now it's ${ctx.cls}${ctx.where ? ' in ' + ctx.where : ''}.`;
  }
  if (/what time|the time|when.*(bell|over|end)/.test(t)) return `It's ${ctx.time}. ${ctx.bellIn ? 'The bell rings in ' + ctx.bellIn + '.' : ''}`.trim();
  if (/lunch|hungry|food|eat|menu/.test(t)) return pick([`Today's lunch is ${ctx.lunch}. I'm starving!`, `${cap(ctx.lunch)}! Lunch is 5th period.`, `I heard it's ${ctx.lunch}. Sit with me at lunch?`]);
  if (/where('?s| is| are)/.test(t)) {
    for (const [re, ans] of PLACES) if (re.test(t)) return ans;
    const m = t.match(/room (\d{3})/);
    if (m) return `Room ${m[1]} is ${m[1][0] === '2' ? 'upstairs' : 'downstairs'}. Room numbers are on the signs by each door.`;
  }
  if (/homework|test|quiz|exam/.test(t)) return pick(['Don\'t even remind me 😩', 'No homework in the demo! 😎', 'I think there\'s a quiz soon... maybe?', 'I always forget my homework lol']);
  const favm = t.match(/favorite (subject|class|food|sport|color|colour|music|song|game)/);
  if (favm) {
    const k = favm[1] === 'class' ? 'subject' : favm[1] === 'colour' ? 'color' : favm[1] === 'song' ? 'music' : favm[1];
    return pick([`My favorite ${favm[1]}? ${cap(P.fav[k])}!`, `Easy. ${cap(P.fav[k])}. What's yours?`, `Probably ${P.fav[k]}.`]);
  }
  const likem = t.match(/do you like ([a-z0-9 ]+)/);
  if (likem) return pick([`${cap(likem[1].trim())}? Yeah, it's cool!`, `Kinda! ${cap(likem[1].trim())} is alright.`, `Not really, but no hate 😂`, `YES. ${cap(likem[1].trim())} is the best.`]);
  if (/joke|funny|make me laugh/.test(t)) return pick(JOKES);
  if (/basketball|volleyball|play|game|hoop/.test(t)) return pick(['We can play in gym! Coach Davis has a blue bag with basketballs and a volleyball.', 'Bet. I\'ll beat you at volleyball in gym 😤', 'I love gym. Free play is the best.']);
  if (/(you'?re|ur|you are) (cool|nice|funny|smart|awesome|great|the best)|i like you|you'?re my friend|be friends|friends\?/.test(t)) return pick(['Aww, thanks! You\'re cool too 😊', 'Haha thanks! Friends? 🤝', 'Stop, you\'re making me blush 😂']);
  if (/thank|thx|ty\b/.test(t)) return pick(['No problem!', 'Anytime!', 'You got it.']);
  if (/\b(bye|see you|see ya|later|cya|gtg)\b/.test(t)) return pick(['See ya!', 'Later!', 'Bye! 👋']);
  if (/\b(lol|haha|lmao|😂)\b/.test(t)) return pick(['Hahaha', '😂😂', 'LOL right?']);
  if (/teacher|mr\.|ms\.|mrs\./.test(t)) return pick([`${ctx.teacherName || 'Our teacher'} is actually pretty nice.`, 'I think the teachers here are cool.', 'Shh, the teacher might hear you 😂']);
  if (/\?$/.test(t)) return pick(['Hmm, good question. What do you think?', 'I\'m not sure! Maybe ask the teacher?', 'No idea honestly 😅', 'Yeah, I think so!']);
  if (P.kind === 'shy') return pick(['Oh, cool.', 'Yeah...', 'That\'s nice :)']);
  void me;
  return null;
}

function teacherReply(who, t, ctx) {
  if (/\b(stupid|dumb|idiot|shut up|hate|ugly|loser)\b/.test(t)) return 'Let\'s use kind words in this school, please.';
  if (/^(hi|hey|hello|good morning|yo|sup)\b/.test(t)) return pick([`Good morning, ${ctx.me}!`, `Hello ${ctx.me}! Glad you're here.`, `Hi ${ctx.me}! Ready to learn?`]);
  if (/how (are|r) (you|u)/.test(t)) return pick(['I\'m doing great, thanks for asking!', 'Wonderful! Even better now that class has started.']);
  if (/help|don'?t (get|understand)|confused|hint/.test(t)) {
    if (ctx.hint) return ctx.hint;
    return 'Take a look at the board, and come show me your paper when you\'re ready!';
  }
  if (/bathroom|restroom/.test(t)) return 'Sure, go ahead! The bathrooms are down the hall on the right. You don\'t need a pass.';
  if (/lunch|food/.test(t)) return `Lunch is 5th period. Today it's ${ctx.lunch}.`;
  if (/what (are we|do we) (doing|learning)|today'?s lesson|topic/.test(t)) return ctx.topic ? `Today we're learning about ${ctx.topic.toLowerCase()}.` : 'We\'re going to have a great class today!';
  if (/homework/.test(t)) return 'No homework tonight. Enjoy the demo!';
  if (/where('?s| is)/.test(t)) {
    for (const [re, ans] of PLACES) if (re.test(t)) return ans;
  }
  if (/thank/.test(t)) return 'You\'re welcome!';
  if (/bye|see you/.test(t)) return 'See you next time!';
  if (ctx.inClass) return pick(['Good thought! Let\'s keep our focus on the lesson for now.', 'Interesting! Write that down on your paper.', 'Let\'s save the chatting for after class, okay?']);
  return pick(['That\'s great to hear.', 'Keep up the good work!', 'Make sure you get to class on time!']);
}

/** What a classmate answers when the teacher picks them (sometimes wrong!). */
export function studentAnswer(qa, rand = Math.random) {
  if (!qa.keys || !qa.keys.length) {
    return { text: pick(['I want to get a good score on the warm-up!', 'Probably Art, because I like drawing.', 'To be nicer to my little brother.', 'Gym! Because we get to play volleyball.', 'Science, the experiments are fun.']), right: true };
  }
  if (rand() < 0.78) return { text: qa.model.replace(/^(.)/, (c) => c.toUpperCase()), right: true };
  return { text: pick(['Umm... is it the roots?', 'I forgot... sorry 😅', 'Wait, I wrote something different. Uh...', 'Is it... magnets?']), right: false };
}
