# Blackwood Hub

The Blackwood family dashboard: today's plans, the week ahead, a shared shopping list and to-do list, and (later) heating, music and photos. One web app that installs on Android phones from Chrome and runs full screen on a kitchen wall screen.

## What works today

- **Calendar:** reads Google Calendar, one colour per calendar/person. Today, tomorrow and the week ahead.
- **Shopping and To-dos lists:** stored in Google Tasks (lists called "Shopping" and "Jobs", created on first use), so they also work from the Google Tasks app. Paste several lines into the add box and each line becomes its own item.
- **Voice:** tap the mic and say "add milk to the shopping list" (Chrome on Android).
- **Weather:** the next six hours and tomorrow's forecast in the top bar, for a postcode set in Settings. From the Met Office, see [docs/weather.md](docs/weather.md).
- **Matt’s runs this week:** the current week of a running plan, pasted in Settings > Running plan and kept in the family Google account. The format is at the top of `src/lib/runs.ts`.
- **Electricity and gas:** yesterday's cost, a bar for each of the last seven days and the change on the week before, from Octopus Energy. Set up once in Settings, see [docs/energy.md](docs/energy.md).
- **Christmas dinner:** an oven timer at `#dinner`, linked from the home screen 18–26 December. Mark the first dish as in, by tap or voice ("the pork's in"), and it alerts for each dish after that with its temperature. Shared between screens through a Google Tasks list. With notifications turned on (Android phones signed in through the service), reminders arrive with the app closed, sent by a Cloudflare Durable Object in `worker/src/reminders.ts`; other screens need the app open. The dishes are in `src/lib/dinner.ts`.
- **Christmas game:** adding and letter tracing for young children, at `games/christmas/`, linked from the home screen on the same dates. A plain page of its own that runs in browsers back to Chrome 49. The letter sounds are `sounds/a.mp3` to `z.mp3`; `docs/split-letter-sounds.py` cuts them from one a-to-z recording.
- **Reindeer poo patrol:** a silly catching game for young children, at `games/reindeer-poo/`, linked beside the Christmas game. Ten levels, an endless mode and power-ups. One plain page that runs in browsers back to Chrome 49.
- **Layouts:** phone layout, plus three wall-screen layouts (Planner, Kitchen, Calm) chosen in Settings.
- **Sample data:** until Google is connected, the app shows realistic sample data.

Photos come from Google Photos (Settings > Photos). Heating (Hive) and music (Sonos) are previews with sample data for now. See [docs/roadmap.md](docs/roadmap.md).

## Run it locally

Needs Node.js 22 or later.

```sh
npm install
cp .env.example .env   # then paste your Google client ID (docs/google-setup.md)
npm run dev            # http://localhost:5173
```

Checks: `npm test` (unit tests), `npm run check` (types), `npm run build`.

## How it fits together

- Svelte 5 + TypeScript, built with Vite, made installable with `vite-plugin-pwa`.
- Runs in the browser. On its own, Google sign-in lasts about an hour and then shows a one-tap **Reconnect** button. With the small sign-in service in `worker/` (Cloudflare Workers, free), devices stay signed in. Setup: [docs/stay-signed-in.md](docs/stay-signed-in.md).
- `src/lib/types.ts` defines a `DataSource`; `sample.ts` and `google.ts` implement it. Adding Home Assistant later means adding another source.

## The family Google account

Google Tasks lists can't be shared between Google accounts. So both phones sign in to **one household Google account**, and each person shares their own calendar with it (Google Calendar → Settings → Share with specific people). The app then shows every calendar that account can see.
