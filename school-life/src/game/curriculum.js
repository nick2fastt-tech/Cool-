// What each class teaches, by grade. Math / Algebra I / English: a lesson, a 3-question
// warm-up and a 5-question worksheet (multiple choice: circle the answer on your paper).
// Other classes: a short lesson + questions the teacher asks the class (answer in chat).
// mc: [question, [choices A-D], index of the right answer, explanation for "going over it"]

const MC = (q, c, a, why) => ({ q, c, a, why });
const QA = (q, keys, model) => ({ q, keys, model });

export const CURRICULUM = {
  Math: {
    6: {
      topic: 'Fractions, ratios and percents',
      intro: ['Good morning, mathematicians! Today we\'re working with fractions, ratios and percents.', 'A ratio compares two amounts. 4 cats to 6 dogs is 4:6, and we can simplify it like a fraction.'],
      lesson: ['To divide fractions, keep the first one, flip the second one, and multiply.', 'Percent means "out of 100". 25% is the same as 25 out of 100, or one quarter.'],
      warmup: [
        MC('3/4 + 1/8 = ?', ['5/8', '7/8', '4/12', '1'], 1, '3/4 is 6/8, and 6/8 + 1/8 = 7/8.'),
        MC('Simplify 12/18', ['2/3', '3/4', '6/9', '4/5'], 0, 'Divide the top and bottom by 6: 12/18 = 2/3.'),
        MC('Write 0.6 as a fraction', ['6/100', '3/5', '1/6', '2/3'], 1, '0.6 is 6/10, which simplifies to 3/5.'),
      ],
      work: [
        MC('4 cats to 6 dogs simplifies to...', ['4:6', '3:2', '2:3', '1:2'], 2, 'Divide both numbers by 2: 4:6 = 2:3.'),
        MC('2/3 ÷ 1/3 = ?', ['2/9', '1/2', '3', '2'], 3, 'Keep, change, flip: 2/3 × 3/1 = 6/3 = 2.'),
        MC('Area of a 7 cm by 5 cm rectangle', ['12 cm²', '35 cm²', '24 cm²', '70 cm²'], 1, 'Area is length times width: 7 × 5 = 35 square centimeters.'),
        MC('If x = 4, what is 3x + 2?', ['14', '9', '12', '34'], 0, '3 times 4 is 12, plus 2 is 14.'),
        MC('25% of 80 = ?', ['40', '8', '25', '20'], 3, '25% is one quarter, and a quarter of 80 is 20.'),
      ],
    },
    7: {
      topic: 'Integers, proportions and equations',
      intro: ['Good morning! Today: integers, proportions and solving equations.', 'When you multiply two negative numbers, the answer is positive.'],
      lesson: ['To solve an equation, do the same thing to both sides until x is by itself.', 'A proportion says two ratios are equal. If 3 pencils cost $1.50, each pencil costs 50 cents.'],
      warmup: [
        MC('-7 + 12 = ?', ['5', '-19', '-5', '19'], 0, 'Start at -7 and move 12 to the right: you land on 5.'),
        MC('(-3) × (-4) = ?', ['-12', '-7', '12', '7'], 2, 'Negative times negative is positive: 12.'),
        MC('Solve: x + 9 = 15', ['24', '6', '-6', '15'], 1, 'Subtract 9 from both sides: x = 6.'),
      ],
      work: [
        MC('3 pencils cost $1.50. How much do 7 cost?', ['$4.50', '$2.10', '$3.50', '$10.50'], 2, 'Each pencil is 50 cents, so 7 pencils cost $3.50.'),
        MC('Solve: 4x = 28', ['7', '24', '32', '112'], 0, 'Divide both sides by 4: x = 7.'),
        MC('30% of 150 = ?', ['30', '4.5', '50', '45'], 3, '10% of 150 is 15, so 30% is 45.'),
        MC('Chance of rolling a 3 on one die', ['1/3', '1/6', '1/2', '3/6'], 1, 'There is one 3 out of six sides: 1/6.'),
        MC('-15 ÷ 3 = ?', ['5', '-45', '-5', '12'], 2, 'Negative divided by positive is negative: -5.'),
      ],
    },
  },
  'Algebra I': {
    8: {
      topic: 'Linear equations, slope and exponents',
      intro: ['Welcome to Algebra I! Today we\'re solving equations and finding slope.', 'Slope is rise over run. In y = mx + b, m is the slope and b is where the line crosses the y-axis.'],
      lesson: ['To find the slope between two points, subtract the y values and divide by the difference in the x values.', 'An exponent tells you how many times to multiply a number by itself: 2 to the 5th is 2×2×2×2×2.'],
      warmup: [
        MC('Solve: 2x + 3 = 11', ['7', '5.5', '4', '8'], 2, 'Subtract 3: 2x = 8. Divide by 2: x = 4.'),
        MC('3² + 4² = ?', ['25', '49', '14', '7'], 0, '9 plus 16 is 25.'),
        MC('Slope of y = 5x - 2', ['-2', '2', '-5', '5'], 3, 'The number in front of x is the slope: 5.'),
      ],
      work: [
        MC('Solve: 3x - 7 = 14', ['3', '7', '21', '2.3'], 1, 'Add 7: 3x = 21. Divide by 3: x = 7.'),
        MC('Slope through (1, 2) and (3, 8)', ['6', '1/3', '3', '2'], 2, 'Rise is 8 - 2 = 6, run is 3 - 1 = 2, and 6 ÷ 2 = 3.'),
        MC('2⁵ = ?', ['10', '25', '64', '32'], 3, '2×2×2×2×2 = 32.'),
        MC('If f(x) = 2x + 1, what is f(4)?', ['9', '7', '8', '10'], 0, 'Put 4 in for x: 2 times 4 plus 1 is 9.'),
        MC('x + y = 10 and x - y = 2. What is x?', ['4', '8', '6', '5'], 2, 'Add the two equations: 2x = 12, so x = 6.'),
      ],
    },
    9: {
      topic: 'Multi-step equations, factoring and quadratics',
      intro: ['Good morning! Today: multi-step equations, inequalities and factoring.', 'To factor x² + 5x + 6, find two numbers that multiply to 6 and add to 5: that\'s 2 and 3.'],
      lesson: ['When you solve x² = 49, remember there are two answers: 7 and -7.', 'The vertex form y = (x - h)² + k has its vertex at the point (h, k).'],
      warmup: [
        MC('Solve: 5(x - 2) = 15', ['1', '5', '3', '13'], 1, 'Divide by 5: x - 2 = 3. Add 2: x = 5.'),
        MC('Simplify: 3x + 4x - 2', ['7x - 2', '5x', '12x - 2', '7x + 2'], 0, 'Combine like terms: 3x + 4x = 7x, so it\'s 7x - 2.'),
        MC('Solve: x - 4 > 6', ['x > 2', 'x < 10', 'x > 24', 'x > 10'], 3, 'Add 4 to both sides: x > 10.'),
      ],
      work: [
        MC('Factor: x² + 5x + 6', ['(x + 1)(x + 6)', '(x + 2)(x + 3)', '(x - 2)(x - 3)', '(x + 5)(x + 1)'], 1, '2 times 3 is 6 and 2 plus 3 is 5: (x + 2)(x + 3).'),
        MC('Solve: x² = 49', ['x = ±7', 'x = 7 only', 'x = 24.5', 'x = ±49'], 0, 'Both 7 and -7 squared make 49.'),
        MC('(x + 3)² = ?', ['x² + 9', 'x² + 3x + 9', 'x² + 6x + 9', '2x + 6'], 2, '(x + 3)(x + 3) = x² + 3x + 3x + 9 = x² + 6x + 9.'),
        MC('Vertex of y = (x - 2)² + 1', ['(-2, 1)', '(1, 2)', '(2, -1)', '(2, 1)'], 3, 'In vertex form (x - h)² + k the vertex is (h, k) = (2, 1).'),
        MC('Solve: 2x + 5 = x - 3', ['-8', '8', '2', '-2/3'], 0, 'Subtract x: x + 5 = -3. Subtract 5: x = -8.'),
      ],
    },
  },
  English: {
    6: {
      topic: 'Parts of speech and figurative language',
      intro: ['Good morning, writers! Today we\'re reviewing parts of speech and figurative language.', 'A noun is a person, place or thing. A verb is an action. An adjective describes a noun. An adverb describes a verb.'],
      lesson: ['A simile compares two things using "like" or "as". A metaphor says one thing IS another.', 'Personification gives human actions to things that aren\'t human, like "the wind whispered".'],
      warmup: [
        MC('Which word is a noun? "The dog ran quickly."', ['The', 'ran', 'dog', 'quickly'], 2, '"Dog" is a thing, so it\'s the noun.'),
        MC('Pick the correct sentence', ['Their going home.', 'There going home.', 'Theyre going home.', 'They\'re going home.'], 3, '"They\'re" means "they are".'),
        MC('"Quickly" is a(n)...', ['adverb', 'verb', 'adjective', 'noun'], 0, 'It describes how someone does something, so it\'s an adverb.'),
      ],
      work: [
        MC('"The sun smiled down on us" is...', ['a simile', 'personification', 'a rhyme', 'a fact'], 1, 'The sun can\'t really smile, so that\'s personification.'),
        MC('Which word is an adjective? "The tall girl laughed."', ['laughed', 'girl', 'The', 'tall'], 3, '"Tall" describes the girl.'),
        MC('The plural of "child" is...', ['childs', 'children', 'childes', 'childrens'], 1, '"Child" is irregular: one child, two children.'),
        MC('"As brave as a lion" is a...', ['simile', 'metaphor', 'onomatopoeia', 'idiom'], 0, 'It uses "as" to compare, so it\'s a simile.'),
        MC('Which word is a verb? "She jumped high."', ['She', 'high', 'jumped', 'none'], 2, '"Jumped" is the action.'),
      ],
    },
    7: {
      topic: 'Grammar, figurative language and theme',
      intro: ['Good morning! Today: subject-verb agreement, figurative language and theme.', 'A collective noun like "group" or "team" is singular, so it takes "is", not "are".'],
      lesson: ['Hyperbole is a huge exaggeration, like "I\'ve told you a million times!"', 'The theme is the big message or lesson of a story, not just what happens.'],
      warmup: [
        MC('"The group of students ___ ready."', ['are', 'is', 'were', 'be'], 1, 'The subject is "group", which is singular: the group is ready.'),
        MC('A synonym for "happy"', ['sad', 'tired', 'joyful', 'angry'], 2, 'Synonyms mean the same thing: happy and joyful.'),
        MC('"Buzz" and "sizzle" are examples of...', ['onomatopoeia', 'alliteration', 'metaphor', 'simile'], 0, 'They sound like what they mean: onomatopoeia.'),
      ],
      work: [
        MC('"Time is a thief" is a...', ['simile', 'hyperbole', 'metaphor', 'personification'], 2, 'It says time IS a thief, without "like" or "as": a metaphor.'),
        MC('The main message of a story is the...', ['plot', 'setting', 'conflict', 'theme'], 3, 'The theme is the message or lesson.'),
        MC('"I\'ve told you a million times!" is...', ['hyperbole', 'a simile', 'a fact', 'onomatopoeia'], 0, 'Nobody said it a million times: it\'s an exaggeration, hyperbole.'),
        MC('Which sentence is correct?', ['Him and I went.', 'He and I went.', 'Me and he went.', 'Him and me went.'], 1, 'Use subject pronouns: "He and I went."'),
        MC('An antonym of "ancient"', ['old', 'huge', 'modern', 'broken'], 2, 'Antonyms are opposites: ancient and modern.'),
      ],
    },
    8: {
      topic: 'Literary devices and story structure',
      intro: ['Good morning! Today we\'re looking at irony, point of view and story structure.', 'Irony is when the opposite of what you expect happens, like a fire station burning down.'],
      lesson: ['Foreshadowing is a hint about what will happen later in the story.', 'The climax is the turning point, the most exciting part of the story.'],
      warmup: [
        MC('"The fire station burned down" is an example of...', ['a simile', 'irony', 'rhyme', 'alliteration'], 1, 'You\'d expect a fire station to be safe from fire: that\'s irony.'),
        MC('Which is a complete sentence?', ['Because I was late.', 'Running to class.', 'After the bell rang.', 'I was late to class.'], 3, 'It has a subject and a verb and a complete thought.'),
        MC('The prefix "un-" means...', ['not', 'again', 'before', 'under'], 0, 'Unhappy means not happy.'),
      ],
      work: [
        MC('A story told by "I" is in...', ['second person', 'third person', 'first person', 'no person'], 2, 'The narrator says "I", so it\'s first person.'),
        MC('Foreshadowing is...', ['a flashback', 'a hint about what will happen', 'a funny moment', 'the ending'], 1, 'Foreshadowing hints at future events.'),
        MC('"Peter Piper picked a peck" shows...', ['alliteration', 'metaphor', 'irony', 'theme'], 0, 'The same starting sound repeats: alliteration.'),
        MC('Which word is spelled correctly?', ['recieve', 'receeve', 'riceive', 'receive'], 3, 'I before E, except after C: receive.'),
        MC('The turning point of a story is the...', ['exposition', 'resolution', 'climax', 'setting'], 2, 'The climax is the turning point.'),
      ],
    },
    9: {
      topic: 'Rhetoric, Shakespeare and grammar',
      intro: ['Good morning! Today: persuasive appeals, Shakespeare and some tricky grammar.', 'Ethos is credibility, pathos is emotion and logos is logic. Writers use all three to persuade.'],
      lesson: ['Dramatic irony is when the audience knows something a character doesn\'t.', 'Use a semicolon to join two complete sentences that are closely related.'],
      warmup: [
        MC('Ethos, pathos and logos are...', ['rhyme schemes', 'kinds of poems', 'persuasive appeals', 'verb tenses'], 2, 'They\'re the three persuasive appeals.'),
        MC('"The weather will ___ the game."', ['affect', 'effect', 'afect', 'efect'], 0, '"Affect" is usually the verb, "effect" is usually the noun.'),
        MC('A 14-line poem is a...', ['haiku', 'sonnet', 'limerick', 'ballad'], 1, 'Sonnets have 14 lines.'),
      ],
      work: [
        MC('"To be, or not to be" is from...', ['Romeo and Juliet', 'Macbeth', 'Hamlet', 'Othello'], 2, 'Hamlet says it in Act 3.'),
        MC('An appeal to emotion is...', ['pathos', 'ethos', 'logos', 'kairos'], 0, 'Pathos appeals to feelings.'),
        MC('Dramatic irony is when...', ['two lines rhyme', 'a joke is told', 'the story ends', 'the audience knows something a character doesn\'t'], 3, 'The audience knows more than the character.'),
        MC('Which uses a semicolon correctly?', ['I studied; and passed.', 'I studied; I passed.', 'I; studied hard.', 'Because; I studied.'], 1, 'A semicolon joins two complete sentences.'),
        MC('The author\'s attitude toward a subject is the...', ['mood', 'plot', 'tone', 'setting'], 2, 'Tone is the author\'s attitude; mood is how the reader feels.'),
      ],
    },
  },
  Photosynthesis: {
    6: {
      topic: 'How plants make food',
      intro: ['Welcome to science! Today we\'re learning how plants make their own food: photosynthesis.', 'Plants take in sunlight, water and carbon dioxide, and they make sugar and oxygen.'],
      lesson: ['The green color in leaves comes from chlorophyll. It catches the sunlight.', 'Most photosynthesis happens in the leaves, and the oxygen goes out into the air for us to breathe.'],
      qa: [
        QA('What three things do plants need to make their own food?', ['sun', 'light', 'water', 'carbon', 'co2', 'air'], 'Sunlight, water and carbon dioxide.'),
        QA('What gas do plants give off that we breathe?', ['oxygen', 'o2'], 'Oxygen!'),
        QA('What makes leaves green?', ['chlorophyll'], 'Chlorophyll.'),
        QA('In which part of the plant does most photosynthesis happen?', ['leaf', 'leaves'], 'In the leaves.'),
      ],
    },
    7: {
      topic: 'Chloroplasts and cellular respiration',
      intro: ['Good morning, scientists! Today: where photosynthesis happens inside the cell.', 'Inside plant cells are chloroplasts. That\'s where light energy becomes chemical energy.'],
      lesson: ['Plants make glucose, a sugar, and use it for energy.', 'Cellular respiration is the opposite of photosynthesis: it uses oxygen and glucose and gives off carbon dioxide.'],
      qa: [
        QA('Which part of the plant cell does photosynthesis happen in?', ['chloroplast'], 'The chloroplasts.'),
        QA('What kind of sugar do plants make?', ['glucose', 'sugar'], 'Glucose.'),
        QA('How are photosynthesis and cellular respiration related?', ['opposite', 'reverse', 'backwards', 'oxygen', 'carbon'], 'They\'re opposites: one makes oxygen and glucose, the other uses them.'),
        QA('Why are plants called producers?', ['make', 'own food', 'produce', 'food'], 'Because they make their own food.'),
      ],
    },
    9: {
      topic: 'Light reactions and the Calvin cycle',
      intro: ['Good morning! Today we go deeper: the two stages of photosynthesis.', 'The light-dependent reactions happen in the thylakoids and make ATP and NADPH.'],
      lesson: ['The Calvin cycle happens in the stroma. It uses ATP and NADPH to turn carbon dioxide into glucose.', 'The overall equation: 6CO2 + 6H2O + light energy makes C6H12O6 + 6O2.'],
      qa: [
        QA('What are the two stages of photosynthesis?', ['light', 'calvin', 'dependent', 'independent'], 'The light-dependent reactions and the Calvin cycle.'),
        QA('Which molecule stores energy for the cell?', ['atp'], 'ATP.'),
        QA('Where in the chloroplast does the Calvin cycle happen?', ['stroma'], 'In the stroma.'),
        QA('What is the main product of photosynthesis?', ['glucose', 'c6h12o6', 'sugar'], 'Glucose, C6H12O6.'),
      ],
    },
  },
  'Social Studies': {
    7: {
      topic: 'World geography',
      intro: ['Good morning, explorers! Today: world geography.', 'There are seven continents and five oceans on Earth.'],
      lesson: ['The equator is an imaginary line around the middle of the Earth.', 'The Pacific is the biggest ocean. It\'s bigger than all the land on Earth put together!'],
      qa: [
        QA('Name one of the seven continents.', ['africa', 'asia', 'europe', 'north america', 'south america', 'australia', 'antarctica', 'oceania'], 'Africa, Asia, Europe, North America, South America, Australia or Antarctica.'),
        QA('What is the largest ocean?', ['pacific'], 'The Pacific Ocean.'),
        QA('What is the imaginary line around the middle of the Earth called?', ['equator'], 'The equator.'),
        QA('Name a country in South America.', ['brazil', 'argentina', 'chile', 'peru', 'colombia', 'venezuela', 'ecuador', 'bolivia', 'uruguay', 'paraguay', 'guyana', 'suriname'], 'Brazil, Argentina, Chile, Peru, Colombia...'),
      ],
    },
    8: {
      topic: 'The founding of the United States',
      intro: ['Good morning! Today: how the United States government started.', 'The Declaration of Independence was signed in 1776.'],
      lesson: ['The Constitution splits power into three branches: legislative, executive and judicial.', 'The first ten amendments to the Constitution are called the Bill of Rights.'],
      qa: [
        QA('In what year was the Declaration of Independence signed?', ['1776'], '1776.'),
        QA('What are the three branches of government?', ['legislative', 'executive', 'judicial'], 'Legislative, executive and judicial.'),
        QA('Who was the first president of the United States?', ['washington'], 'George Washington.'),
        QA('What are the first ten amendments called?', ['bill of rights'], 'The Bill of Rights.'),
      ],
    },
  },
  Spanish: {
    8: {
      topic: 'Greetings and numbers',
      intro: ['¡Hola, clase! Today we\'re practicing greetings and numbers in Spanish.', 'Hola means hello, and adiós means goodbye.'],
      lesson: ['Gracias means thank you, and por favor means please.', 'Uno, dos, tres, cuatro, cinco: one, two, three, four, five.'],
      qa: [
        QA('How do you say "hello" in Spanish?', ['hola'], '¡Hola!'),
        QA('What does "gracias" mean?', ['thank'], 'Thank you.'),
        QA('Count to three in Spanish.', ['uno', 'dos', 'tres'], 'Uno, dos, tres.'),
        QA('How do you say "goodbye" in Spanish?', ['adios', 'adiós', 'hasta luego', 'chao', 'chau'], 'Adiós, or hasta luego.'),
      ],
    },
    9: {
      topic: 'Conversations and verbs',
      intro: ['¡Buenos días! Today: simple conversations and -ar verbs.', '¿Cómo estás? means how are you. You can answer: estoy bien, gracias.'],
      lesson: ['To conjugate hablar for yo, drop the -ar and add -o: hablo.', 'Me llamo means my name is. Me llamo Señora Morales.'],
      qa: [
        QA('How do you say "How are you?" in Spanish?', ['como estas', 'cómo estás', 'que tal', 'qué tal', 'como esta'], '¿Cómo estás?'),
        QA('What is the Spanish word for "school"?', ['escuela'], 'Escuela.'),
        QA('What is "hablar" for "yo"?', ['hablo'], 'Yo hablo.'),
        QA('What does "Me llamo..." mean?', ['name', 'call'], 'My name is...'),
      ],
    },
  },
  Art: {
    6: {
      topic: 'The color wheel',
      intro: ['Welcome, artists! Today: the color wheel.', 'The primary colors are red, yellow and blue. You can\'t make them by mixing other colors.'],
      lesson: ['Mixing two primary colors makes a secondary color: blue and yellow make green.', 'Warm colors are red, orange and yellow. Cool colors are blue, green and purple.'],
      qa: [
        QA('What are the three primary colors?', ['red', 'yellow', 'blue'], 'Red, yellow and blue.'),
        QA('What color do you get when you mix blue and yellow?', ['green'], 'Green.'),
        QA('Name a warm color.', ['red', 'orange', 'yellow'], 'Red, orange or yellow.'),
        QA('What do we call a painting of a person\'s face?', ['portrait'], 'A portrait.'),
      ],
    },
    9: {
      topic: 'Elements of art and famous artists',
      intro: ['Good morning! Today: the elements of art and some famous artists.', 'The elements of art are line, shape, color, form, space, texture and value.'],
      lesson: ['Complementary colors are across from each other on the color wheel, like red and green.', 'A still life is a drawing or painting of objects that don\'t move, like fruit in a bowl.'],
      qa: [
        QA('Name one of the elements of art.', ['line', 'shape', 'color', 'colour', 'form', 'space', 'texture', 'value'], 'Line, shape, color, form, space, texture or value.'),
        QA('Who painted the Mona Lisa?', ['vinci', 'leonardo'], 'Leonardo da Vinci.'),
        QA('What are complementary colors?', ['opposite', 'across'], 'Colors opposite each other on the color wheel.'),
        QA('What is a still life?', ['object', 'fruit', 'bowl', 'thing', 'not moving', 'don\'t move'], 'Art of objects that don\'t move.'),
      ],
    },
  },
  Auditorium: {
    7: {
      topic: 'Drama and the stage',
      intro: ['Welcome to the auditorium! Today we\'re talking about drama and performing.', 'The stage is where actors perform, and the audience sits in the house.'],
      lesson: ['A monologue is a long speech by one character.', '"Break a leg" is how actors say good luck before a show.'],
      qa: [
        QA('What do we call the area where actors perform?', ['stage'], 'The stage.'),
        QA('What is a monologue?', ['one', 'alone', 'speech', 'single'], 'A long speech by one character.'),
        QA('Name a famous playwright.', ['shakespeare', 'miller', 'williams', 'wilde', 'chekhov', 'ibsen', 'wilson', 'hansberry', 'miranda'], 'William Shakespeare is the most famous one.'),
        QA('What does "break a leg" mean?', ['luck'], 'Good luck!'),
      ],
    },
  },
  Homeroom: {
    all: {
      topic: 'Homeroom',
      intro: ['Good morning, everyone! Let\'s take attendance and get ready for the day.'],
      lesson: ['Remember to check your schedule. You can see it any time with the schedule button.', 'Be kind to each other today, and have a great day of learning!'],
      qa: [
        QA('What\'s one goal you have for today?', [], 'Any goal works!'),
        QA('What\'s your favorite class so far, and why?', [], 'Every answer is a good answer!'),
      ],
    },
  },
};

/** Lesson plan for a class + grade (falls back to the closest grade). */
export function planFor(cls, grade) {
  const c = CURRICULUM[cls];
  if (!c) return null;
  if (c.all) return c.all;
  if (c[grade]) return c[grade];
  const gs = Object.keys(c).map(Number).sort((a, b) => Math.abs(a - grade) - Math.abs(b - grade));
  return c[gs[0]];
}

export const LETTERS = ['A', 'B', 'C', 'D'];

/** Does a free answer match a question? (any keyword, case-insensitive) */
export function answerMatches(qa, text) {
  if (!qa.keys || !qa.keys.length) return text.trim().length > 1;
  const t = ' ' + text.toLowerCase().replace(/[^a-z0-9áéíóúñ ]+/g, ' ') + ' ';
  return qa.keys.some((k) => t.includes(k));
}
