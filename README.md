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
    PORT=3000 PLAYER_PASSWORD=player ADMIN_PASSWORD=admin node server.js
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
| `PLAYER_PASSWORD`, `ADMIN_PASSWORD` | The shared login passwords. Without them nobody can log in. |
| `SESSION_SECRET` | Signs the login cookie. Any long random text. Without it, a restart logs everybody out. |
| `API_KEY` | Key the rink camera sends with its pictures to `/cam`. |
| `PORT` | Defaults to 5173. |

## Data Storage

`server.js` keeps the roster, teams and scores as JSON files in `data/`. Reading or changing them requires a login.
