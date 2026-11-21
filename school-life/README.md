# School Life — Demo V1.01

A 3D first-person school game for phones (it also runs in any desktop browser).
Built with [three.js](https://threejs.org). Every texture, person and sound effect is made in
code, so the only media file is your theme song.

![Main menu](screenshots/menu.jpg)

## What's new in V1.01

| Feature | Details |
| --- | --- |
| **No loading screen** | The account card / main menu shows right away while the 3D school builds behind it. |
| **Your progress saves** | Everything saves to your Gmail account: your character, settings, where you are in the day, attendance, worksheets and stats. Press Play and pick **Continue** to jump back in. On the Node server it's saved online too. |
| **Detailed people** | Faces with eyes that blink, irises, noses, ears, eyebrows and lips. 8 skin tones, 6 hair colors, 6 eye colors, **3 body types** (slim, average, broad) and 3 heights per gender (5'7"/5'9"/5'11", 5'1"/5'3"/5'5"). |
| **10 hairstyles** | Classic crop, buzz cut, fade with curls, afro, twists, long & straight, ponytail, top bun, box braids and afro puffs. Long hair, ponytails, braids, twists and puffs **swing** when people move. |
| **New outfits** | White T-shirt, **tank top**, **black shorts** and a **grey tech fleece** top + joggers (no logos). Jeans and black shoes too. |
| **Character button** | Unlocked: make your own character. You'll see yourself in the bathroom mirrors. |
| **Room 107** | Social Studies, on the 1st floor next to English. |
| **Bathrooms** | Down the hall on the right (past the library): boys' and girls' rooms with stalls (pee or poop, then flush), sinks and a cool LED mirror that shows your character. No pass needed. |
| **Elevator** | At the end of the 1st-floor hall. Call it, step in, ride to the other floor. |
| **2nd floor** | A big **gym** (light orange court, dark blue bleachers, two hoops, a volleyball net), the **cafeteria**, **201 Art** and **202 Spanish**. |
| **Real classwork** | Math, Algebra I and English: a lesson, a 3-question warm-up, a 5-question worksheet and going over the answers. Circle your answers on your **paper** with your finger, walk up to the teacher and tap USE: they tell you what's right and what isn't. |
| **Q&A classes** | Photosynthesis, Social Studies, Spanish, Art, Drama and Homeroom: the teacher asks a question, you write it on your paper, then they pick someone random. If it's you, type your answer in the chat and they grade it. |
| **Grade-level lessons** | Every class teaches what your grade learns (6th: ratios, parts of speech... 9th: factoring, Shakespeare, the Calvin cycle...). |
| **Chat** | Top left. Talk to anyone near you: classmates and teachers answer like people (directions, lunch, jokes, favorite things, what's next...). |
| **Morning announcements** | 8:45 AM in 2nd period: a cutscene in the principal's office. Principal Harris hopes your day is going well and says what's for lunch. |
| **Lunch** | 5th period, 60 minutes, upstairs. Line up, get a tray from Ms. Rosa, sit down and eat (tap USE for each bite). |
| **Gym** | Coach Davis has everyone huddle up and takes attendance (say "here" in the chat), then "everyone can play now". His **blue duffel bag** has 3 basketballs, a volleyball and fitness equipment (coming soon). **Basketball** is just you: hold SHOOT and let go in the green. **Volleyball** is with your classmates: SERVE, BUMP, SET, SPIKE, first to 11. |
| **Library** | Search 15 real books and read their first pages. |
| **Class size** | 11 classmates by default; change it in Settings (7-35). Your classmates follow your schedule. |
| **Graphics** | High and Max (Max is the default). Dynamic resolution keeps it smooth, so there's no lag. |
| **Bell** | A real electric school bell (a struck steel gong with hallway echo). |
| **End of the demo** | When the 8th period bell rings at 12:52 PM you go back to the main menu: "Thanks for playing the Demo!" |

### The school day

| Period | Time | |
| --- | --- | --- |
| 1 | 8:00 – 8:30 AM | Homeroom |
| 2 | 8:31 – 9:01 AM | announcements at 8:45 |
| 3 | 9:02 – 9:32 AM | |
| 4 | 9:33 – 10:03 AM | |
| 5 | 10:04 – 11:04 AM | **Lunch** (60 minutes) |
| 6 | 11:05 – 11:35 AM | |
| 7 | 11:36 AM – 12:06 PM | |
| 8 | 12:07 – 12:52 PM | 45 minutes, then the demo ends |

The clock starts at 8:00 AM and goes up **1 minute every 60 seconds**. If you're not in class
15 minutes after the bell (8:15 for 1st period), you're late. Nobody is late for lunch.

| Grade | Classes |
| --- | --- |
| 6th | Homeroom (101), English, Math, Photosynthesis, Lunch, Gym, Art, Library |
| 7th | Homeroom (103), Math, English, Social Studies, Lunch, Photosynthesis, Gym, Auditorium |
| 8th | Homeroom (104), Algebra I, Spanish, English, Lunch, Social Studies, Gym, Library |
| 9th | Homeroom (105), Algebra I, Photosynthesis, English, Lunch, Spanish, Art, Gym |

### Screenshots

| | |
| --- | --- |
| ![Character](screenshots/character.jpg) | ![Settings](screenshots/settings.jpg) |
| ![Everyone's look](screenshots/people.jpg) | ![Faces and hair](screenshots/people-close.jpg) |
| ![Class](screenshots/classroom.jpg) | ![Worksheet checked by the teacher](screenshots/worksheet.jpg) |
| ![Chat](screenshots/chat.jpg) | ![Announcements](screenshots/announcements.jpg) |
| ![Gym](screenshots/gym.jpg) | ![Huddle up](screenshots/gym-huddle.jpg) |
| ![Basketball](screenshots/basketball.jpg) | ![Volleyball](screenshots/volleyball.jpg) |
| ![Cafeteria](screenshots/cafeteria.jpg) | ![Upstairs hallway](screenshots/upstairs.jpg) |
| ![Bathroom mirror](screenshots/bathroom.jpg) | ![Stalls](screenshots/bathroom-stalls.jpg) |
| ![Elevator](screenshots/elevator.jpg) | ![Room 107](screenshots/room-107.jpg) |
| ![Art room](screenshots/art-room.jpg) | ![Reading a book](screenshots/library-book.jpg) |
| ![Library](screenshots/library.jpg) | ![Science lab](screenshots/science-lab.jpg) |
| ![Lobby](screenshots/lobby.jpg) | ![Hallway](screenshots/corridor.jpg) |
| ![Auditorium](screenshots/auditorium.jpg) | ![Schedule](screenshots/schedule.jpg) |
| ![Create account](screenshots/signup.jpg) | ![Thanks for playing](screenshots/thanks.jpg) |

### Choices I made (easy to change)

1. **New rooms:** 107 is Social Studies; upstairs are 201 Art and 202 Spanish (`ROOMS` in
   [`src/config.js`](src/config.js)).
2. **End of the demo:** it ends when 8th period is **over** (12:52 PM), so you get to play 8th period.
3. **"Nike" tech fleece:** it's called the **Grey Tech Fleece** and has no logo (Nike is a trademark).

## How to play

| Phone | Desktop |
| --- | --- |
| Grey joystick (bottom left) = walk. Push it all the way to jog. | `W A S D` or arrow keys (`Shift` to jog) |
| Drag anywhere on the screen = look around | Click + drag the mouse |
| **USE** = doors, sit / stand, talk to people, show your paper to the teacher, eat, the elevator, stalls, sinks, books, the duffel bag | `E` |
| **Chat** (top left) = talk to anyone near you | `T` |
| **PAPER** (next to USE) = your worksheet. Circle answers with your finger. | click the PAPER button |
| Schedule (top right) = your day + Main Menu | `Q` or `Tab` |
| Gym: **SHOOT** (hold, let go in the green), **DROP**; volleyball: **SERVE / BUMP / SET / SPIKE**, **QUIT** | same buttons |

## Run it

```bash
cd school-life
npm install
npm run dev        # http://localhost:5173  (accounts + progress are saved on the device)
```

### Full version with accounts, online progress and emails (Node server)

```bash
npm run build
npm start          # http://localhost:3000
```

`npm start` serves the game **and** the account API (`server/index.js`): passwords are hashed
with scrypt, accounts and progress are stored in `server/data/accounts.json`, and the welcome
email is sent when someone signs up.

## Turning on real emails

**A. Your Gmail (with the Node server)**
1. Turn on 2-Step Verification for the Gmail account that should send the emails.
2. Create an **App Password** at <https://myaccount.google.com/apppasswords>.
3. Start the server with:
   ```bash
   GMAIL_USER=you@gmail.com GMAIL_APP_PASSWORD="abcd efgh ijkl mnop" npm start
   ```
   (Any SMTP server works too: `SMTP_URL=smtps://user:pass@smtp.example.com MAIL_FROM=you@example.com`.)

Without these settings the server still works; it saves each email to `server/outbox/`.

**B. Static hosting (GitHub Pages, no server) with EmailJS**
1. Make a free account at <https://www.emailjs.com>, add your Gmail as an email service, and
   create a template whose **To Email** is `{{to_email}}`, subject `{{subject}}` and content
   `{{{message_html}}}`.
2. Put the three IDs in `EMAIL_CONFIG` in [`src/config.js`](src/config.js) and rebuild.

When neither is set up, the game shows the welcome letter on screen instead.

## Put it on your phone

* **One file:** [`release/School-Life-V1.01.html`](release/School-Life-V1.01.html) has the whole
  game inside it (code, fonts, icon and your theme song). Open it in a browser or send it to your
  phone. Accounts and progress are saved on that device. Rebuild it with `npm run build:html`.
* **Same Wi-Fi:** run `npm run dev` and open the "Network" address it prints on your phone.
* **Online:** deploy the `dist/` folder anywhere, or run the Node server on a host with a
  persistent disk. Set `DATA_DIR` to a folder that survives restarts.
* **GitHub Pages:** copy [`docs/deploy-pages.yml`](docs/deploy-pages.yml) to `.github/workflows/`,
  then in **Settings → Pages** choose **GitHub Actions** and run the workflow.
* **Install it like an app:** open the game in Chrome (Android) or Safari (iPhone) and choose
  **Add to Home Screen**.

## Tests

```bash
npm test                                  # schedule, password hashing, server, progress saving
node tests/e2e/clock-check.cjs            # 8:00 start, late at 8:15, bell at 8:31, 60-min lunch, ends 12:52 -> "Thanks for playing"
node tests/e2e/features-check.cjs         # worksheets + teacher checks, chat, announcements, lunch, gym, bathrooms, library, saving
node tests/e2e/route-check.cjs            # classmates reach every class (stairs + 2nd floor) and sit down
node tests/e2e/mechanics.cjs              # joystick, look, walls, doors, stairs, elevator, sitting (real touch input)
node tests/e2e/shots.cjs                  # the screenshots in this README
```

The browser tests need `npm run dev` running and fail if the page logs any error or warning.

## Project layout

```
school-life/
  index.html, public/          app shell, theme music, icons, manifest, service worker
  src/config.js                rooms, schedules, looks, lunch menus, welcome email text
  src/main.js                  startup (no loading screen)
  src/core/                    schedule, accounts, progress saving, password hashing, audio
  src/ui/                      menus, HUD, chat, paper, character creator, library, icons, styles
  src/engine/                  renderer, procedural textures, materials, geometry batching, physics, sky
  src/world/                   floor plan, building, 2nd floor + gym, bathrooms, rooms, doors, elevator, routes
  src/game/                    player, people (humans.js), classmates + staff, classwork, curriculum,
                               chat replies, gym, announcements, books, play session
  server/                      Node server: static files + account/progress API + welcome email
  tests/                       unit tests and browser tests
```

## Credits

* Theme music: "School Life" by Nick.
* [three.js](https://github.com/mrdoob/three.js) (MIT license).
* Fonts via [Fontsource](https://fontsource.org): Luckiest Guy, Fredoka, Patrick Hand (SIL Open Font License).
* [Nodemailer](https://nodemailer.com) (MIT-0 license) for the welcome email.
* Library books: public-domain texts (Lewis Carroll, Mark Twain, Robert Louis Stevenson, L. Frank Baum,
  J. M. Barrie, Frances Hodgson Burnett, Jack London, Louisa May Alcott, L. M. Montgomery, H. G. Wells,
  Jane Austen, Rudyard Kipling, Charles Dickens, Arthur Conan Doyle, Anna Sewell).
