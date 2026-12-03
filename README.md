# Firefly Flight

A Flappy Bird-style game with log in, leaderboard, game history and an admin page.
It runs as one Cloudflare Worker (`worker.js`) with a D1 database.

Needs:
- a D1 database bound as `DB`
- a Cloudflare secret named `ADMIN_PASSWORD` (never put it in this repository)

Game: the Worker's `workers.dev` link. Admin: the same link plus `/admin.html`.
