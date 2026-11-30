# Air Mail world scores

The arcade itself runs on GitHub Pages or directly from arcade.html. This device stores its ten best finished runs in localStorage. On subright85.github.io, a run also requests a ticket from air-mail-scores.subright.workers.dev. After the run, the pilot can post initials and the score to the world top ten. The public board contains initials, points and distance in metres.

To publish the score service from an authenticated Cloudflare CLI for the subright account, run:

```sh
npx wrangler deploy --config "/Volumes/SanDisk1TB/Github/subright85.github.io/leaderboard/wrangler.toml"
```

The SQLite-backed Durable Object stores the ranking. The server checks ticket signatures, elapsed time and score bounds. The game runs on the client, so this is a casual leaderboard. If the API is unavailable the game and device ranking continue to work.
