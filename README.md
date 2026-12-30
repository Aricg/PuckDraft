# FNHL Beer League Team Balancer

This web application helps manage a roster for a beer league (like the FNHL), rank players based on peer voting, and generate balanced teams for games.

## Features

- **Roster Management:** Add/remove players, set positions (F/D/G), and mark players as active/inactive for a game.
- **Relative Skill Ranking:** Uses a "Top Pick?" (Hot or Not style) voting system to compare players and generate a win/loss ratio. Goalies are compared only against other goalies.
- **Balanced Team Generation:** Drafts active players onto two teams using either a Simple (A,B,A,B) or Serpentine (A,B,B,A) draft based on their win ratio. Forwards are drafted first (Team A gets 1st pick), then Defensemen (Team B gets 1st pick), then Goalies (assigned based on lowest team skater win total).
- **Manual Adjustments:** Allows dragging and dropping players between generated teams for final tweaks.
- **Leaderboard:** View ranked active players on a separate `/leader` page.
- **Dark Mode:** Includes a theme toggle.
- **Data Persistence:** Player data is saved to `data/players.json` by `server.js`.

## Example Screenshot

![Example Screenshot](./example.jpg)

## Setup and Running

1.  **Install Dependencies:**
    ```bash
    npm install
    ```
2.  **Run the development servers**, each in its own terminal:
    ```bash
    PORT=3000 GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... GOOGLE_REDIRECT_URI=http://localhost:5173/auth/google/callback node server.js
    ```
    ```bash
    npm run serve
    ```
    The application will be available at `http://localhost:5173` (or the next available port).
3.  **Run in production:** `npm run build`, then `npm start` with the settings below.

## Settings

`server.js` reads these environment variables:

| Name | Purpose |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | The Google OAuth client players sign in with. |
| `GOOGLE_REDIRECT_URI` | The callback registered with Google. Defaults to `https://fnhl.ca/auth/google/callback`. |
| `GOOGLE_TOKEN_URL` | Where to trade Google's code for the account. Defaults to Google; set it when the app can only reach a local proxy. |
| `SESSION_SECRET` | Signs the login cookie. Any long random text. Without it, a restart logs everybody out. |
| `API_KEY` | Key the rink camera sends with its pictures to `/cam`. |
| `FISHTANK_API_KEY` | Key the fish tank camera sends in the `x-api-key` header to `/cam/live`. Without it, that camera is refused. |
| `PORT` | Defaults to 5173. |

## Logging in

Players sign in with Google. The first time, they pick their name from the roster, and the account is then tied to it.
An admin can undo that with "Unlink Google" next to the name. An admin is an account with
`"admin": true` in `data/google-links.json`, set by hand on the server.
Players can only change their own in/out and waitlist status and vote; the server refuses everything else.

`/`, `/privacy` and `/terms` are public pages in `public/`; `server.js` serves them, so `npm run serve` alone does not.

## Fish tank

Admins see a live fish tank camera on the Cam page. `fishtank.js` keeps only the newest picture, in memory.

Run the tests with `npm test`.

## Data Storage

`server.js` keeps the roster, teams and scores as JSON files in `data/`. Reading or changing them requires a login. `data/google-links.json`
ties Google accounts to players and must never be committed.
