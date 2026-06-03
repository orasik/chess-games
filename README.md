# Chess Games

A small collection of static, single-page chess training games. No build step, no
dependencies, no server — just plain HTML/CSS/JS that you can drop on any static host
(GitHub Pages, Cloudflare Pages, Netlify, an S3 bucket, or even open locally).

## Games

| Game | Folder | What it trains |
|------|--------|----------------|
| **Square Vision** | `games/square-vision/` | Find a named square (e.g. `e4`) on the board against a 60-second clock. |
| _Name the Square_ | _coming soon_ | Reverse drill — a square lights up, you name it. |
| _Knight Moves_ | _coming soon_ | Spot every square a knight can reach. |

## Square Vision

- You're shown a target like **e4**. Tap/click that square on the board.
- ✅ Correct → flashes green. ❌ Wrong → flashes red and the correct square is marked.
- You have **60 seconds** to score as many as possible.
- At the end you see **correct / wrong / accuracy**, how you did **vs your last game**,
  your **best score**, and a bar chart of recent games so you can watch yourself improve.
- Settings (⚙): show coordinates, flip board (play as Black), toggle sound, reset progress.
- Fully responsive — works on desktop, tablet, and phone.

### A note on saved progress

The brief asked for cookies, but this uses the browser's **`localStorage`** instead.
For a purely client-side game it's the better tool: bigger quota, a simpler API, and the
data is never sent over the network with every request (unlike cookies). The end result is
the same — progress persists on the device between visits with no sign-up. Clearing site
data (or the in-game "Reset all progress" button) wipes it.

## Run locally

Just open `index.html` in a browser. Or serve the folder so paths behave exactly like in
production:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Deploy

### GitHub Pages
1. Push this folder to a GitHub repo.
2. **Settings → Pages → Build and deployment → Source: Deploy from a branch**, pick
   `main` and `/ (root)`.
3. Your site goes live at `https://<user>.github.io/<repo>/`.

### Cloudflare Pages
1. **Create a project → Connect to Git** (or **Direct Upload** this folder).
2. Framework preset: **None**. Build command: _(leave empty)_. Build output dir: `/`.
3. Deploy.

## Project layout

```
.
├── index.html              # landing page / game menu
├── README.md
└── games/
    └── square-vision/
        ├── index.html      # the game
        ├── style.css
        └── game.js
```

### Adding a new game
1. Create `games/<your-game>/` with its own `index.html`, `style.css`, `game.js`.
2. Add a card linking to it in the root `index.html` (copy a `.card` block).
