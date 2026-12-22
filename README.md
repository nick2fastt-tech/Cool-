# Cool-
Wow

# SportStreak (Demo)

A 3D basketball gym and an outdoor soccer field in one place, built for phones held sideways. Walk through the door from one sport to the other on servers with 4 to 20 players.

Everyone else in the demo is an AI player, and the game says so wherever a name appears. Join a server from the list, or make your own and choose how many players it has. Your AI friends come along when you invite them, stay near you, pass when you ask, and talk back. It all runs on your phone, so it needs no connection.

## Play it on your own computer

You need Node 20 or newer.

```
npm install
npm start
```

Open http://localhost:8080.

Desktop keys: WASD to move, J shoot/block/tackle, K pass/steal, L skill, Shift sprint, Enter chat, Esc pause. Gamepads work too.

## Rooms with real people (not part of the demo)

The code for real online rooms is still here, switched off. Open the game with `?online=1` on the end of the address, or build it with a server address, and the menus show real rooms and real friends next to the AI ones. The rest of this section is only for that.

People can only meet if the server runs somewhere public. One small server holds the website, the rooms and the profiles.

* **Render**: New → Blueprint → pick this repository. `render.yaml` sets it up. The plan it names costs money, because the disk that stores profiles needs one.
* **Any Docker host**: `docker build -t sso . && docker run -p 8080:8080 -v sso:/data sso`. Put HTTPS in front of it and set `TRUST_PROXY=1`.

| Setting | Meaning |
| --- | --- |
| `PORT` | Port to listen on, 8080 by default |
| `DATA_DIR` | Folder for profiles, friends and reports |
| `ALLOWED_ORIGINS` | Other websites allowed to connect, separated by commas |
| `TRUST_PROXY` | `1` when a hosting proxy sits in front |

Run **one** instance. Rooms live in that process's memory, so two copies would split your players. Pick a region close to them.

## Phone apps

Build the app with your server's address inside it:

```
VITE_SERVER=wss://your-server.example npm run build
npx cap sync
npx cap open android    # Android Studio
npx cap open ios        # Xcode, on a Mac
```

Leave the address out for the demo. The app then plays with AI players only.

## What is where

| Folder | Contents |
| --- | --- |
| `shared/` | The rules and physics. The server and the phone run the same code |
| `server/` | Rooms, matchmaking, friends, chat safety, storage |
| `client/src/game` | Sessions, AI servers and friends, network prediction, camera |
| `client/src/gfx` | Characters, gym, field, crowd |
| `client/src/ui`, `audio` | Menus, touch controls, generated sound and music |
| `tools/assets` | Scripts that made the character and gym files |

The server decides everything. Phones send only stick and button input 30 times a second. Each phone predicts its own player so controls feel instant, then follows the server if they disagree.

In rooms with real people, bots appear only when someone asks for them. Their names start with BOT or KEEPER, and they never count as players online.

## Tests

```
npm test                      # rules, physics, server, prediction
npm run build && npm run test:e2e   # real browsers: touch, soccer, walking between venues, two players online
```

## Before a public launch

* Accounts are a secret stored on the device. There is no password or recovery, so clearing the browser loses the profile.
* Chat has a word filter, rate limits, mute and reports. Reports are saved in `DATA_DIR` and somebody has to read them.
* App stores ask for a privacy policy, an age rating and a way to delete an account.

## Credits

Game code, branding, kits, courts, sounds and music are original. No real teams, leagues, players or brands are used.

* Body and clothing base shapes: MakeHuman and its community assets, CC0
* Movement: the data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
* Sky and ground photographs: Poly Haven, CC0
* Typeface: Barlow, SIL Open Font License
* Libraries: three.js, ws, Vite, Capacitor, meshoptimizer (MIT)
