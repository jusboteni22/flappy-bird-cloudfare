// Firefly Flight: game, admin page and API in one Cloudflare Worker.
// Needs: a D1 database bound as DB, and a secret named ADMIN_PASSWORD.
const GAME_PAGE = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>Firefly Flight</title>\n<style>\nbody { margin:0; background:#0f1226; color:#eee; font-family:system-ui,sans-serif; text-align:center; padding:12px; }\ncanvas { width:100%; max-width:400px; border-radius:10px; touch-action:none; cursor:pointer; }\ninput, button { padding:8px; border-radius:6px; border:0; font-size:15px; margin:3px; }\nbutton { background:#ffe066; color:#222; cursor:pointer; }\na { color:#ffe066; }\nol { max-width:300px; margin:8px auto; padding-left:32px; text-align:left; }\nli span { float:right; }\n.table { overflow-x:auto; }\ntable { margin:12px auto; border-collapse:collapse; }\ntd, th { padding:6px; border-bottom:1px solid #333a66; white-space:nowrap; }\ntd input { width:110px; }\n[hidden] { display:none; }\n</style>\n</head>\n<body>\n<h2>Firefly Flight</h2>\n<form id=\"auth\">\n  <input id=\"username\" placeholder=\"Username\" autocomplete=\"username\" required>\n  <input id=\"password\" type=\"password\" placeholder=\"Password (8+)\" autocomplete=\"current-password\" required>\n  <br><button value=\"login\">Log in</button> <button value=\"register\">Sign up</button>\n</form>\n<div id=\"who\" hidden>Playing as <b id=\"me\"></b> <button id=\"logout\">Log out</button></div>\n<p id=\"status\"></p>\n<canvas id=\"game\" width=\"400\" height=\"600\" hidden></canvas>\n<h3>\ud83c\udfc6 Leaderboard</h3>\n<ol id=\"board\"></ol>\n<script>\nconst $ = id => document.getElementById(id);\nconst canvas = $(\"game\"), ctx = canvas.getContext(\"2d\");\nlet session = null; // { token, username }\ntry { session = JSON.parse(localStorage.getItem(\"ff_session\")); } catch {}\n\nconst GAP = 160, WIDTH = 60, SPEED = 150, GRAVITY = 1200, FLAP = -360, SPACING = 220;\nlet bird, pillars, score, state = \"ready\", best = 0, last = 0, overAt = 0;\n\nfunction reset() {\n  bird = { x: 100, y: 300, v: 0, r: 13 };\n  pillars = [];\n  score = 0;\n}\n\nfunction addPillar(x) {\n  pillars.push({ x, top: 60 + Math.random() * (600 - GAP - 120), passed: false });\n}\n\nfunction flap() {\n  if (state === \"over\" && performance.now() - overAt < 600) return;\n  if (state !== \"play\") { reset(); addPillar(450); state = \"play\"; }\n  bird.v = FLAP;\n}\n\nfunction gameOver() {\n  state = \"over\";\n  overAt = performance.now();\n  best = Math.max(best, score);\n  submitScore(score);\n}\n\nfunction update(dt) {\n  if (state !== \"play\") return;\n  bird.v += GRAVITY * dt;\n  bird.y += bird.v * dt;\n  for (const p of pillars) {\n    p.x -= SPEED * dt;\n    const inside = bird.x + bird.r > p.x && bird.x - bird.r < p.x + WIDTH;\n    if (inside && (bird.y - bird.r < p.top || bird.y + bird.r > p.top + GAP)) return gameOver();\n    if (!p.passed && p.x + WIDTH < bird.x) { p.passed = true; score++; }\n  }\n  if (pillars[pillars.length - 1].x < 400 - SPACING) addPillar(400);\n  pillars = pillars.filter(p => p.x + WIDTH > 0);\n  if (bird.y + bird.r > 600 || bird.y - bird.r < 0) gameOver();\n}\n\nfunction circle(x, y, r, color) {\n  ctx.fillStyle = color;\n  ctx.beginPath();\n  ctx.arc(x, y, r, 0, Math.PI * 2);\n  ctx.fill();\n}\n\nfunction text(t, y, size) {\n  ctx.fillStyle = \"#fff\";\n  ctx.font = `bold ${size}px system-ui`;\n  ctx.textAlign = \"center\";\n  ctx.fillText(t, 200, y);\n}\n\nfunction draw() {\n  ctx.fillStyle = \"#1b1f3b\";\n  ctx.fillRect(0, 0, 400, 600);\n  for (let i = 0; i < 30; i++) circle((i * 97) % 400, (i * 53) % 600, 1, \"#8890c0\");\n  ctx.fillStyle = \"#6b5b95\";\n  for (const p of pillars) {\n    ctx.fillRect(p.x, 0, WIDTH, p.top);\n    ctx.fillRect(p.x, p.top + GAP, WIDTH, 600 - p.top - GAP);\n  }\n  circle(bird.x, bird.y, bird.r + 10, \"rgba(255,230,100,0.2)\");\n  circle(bird.x - 6, bird.y - 12, 8, \"rgba(200,230,255,0.7)\");\n  circle(bird.x, bird.y, bird.r, \"#ffe066\");\n  circle(bird.x + 5, bird.y - 3, 2.5, \"#222\");\n\n  text(score, 60, 40);\n  if (state === \"ready\") text(\"Tap to start\", 250, 28);\n  if (state === \"over\") {\n    text(\"Game Over\", 240, 36);\n    text(`Best: ${best}`, 280, 22);\n    text(\"Tap to retry\", 320, 18);\n  }\n}\n\nfunction loop(now) {\n  const dt = Math.min((now - last) / 1000, 0.03);\n  last = now;\n  update(dt);\n  draw();\n  requestAnimationFrame(loop);\n}\n\nasync function api(path, data) {\n  const res = await fetch(\"/api/\" + path, data && {\n    method: \"POST\",\n    headers: { \"Content-Type\": \"application/json\", Authorization: \"Bearer \" + (session?.token ?? \"\") },\n    body: JSON.stringify(data)\n  });\n  const out = await res.json().catch(() => ({}));\n  if (!res.ok) throw Object.assign(new Error(out.error || \"Server error\"), { status: res.status });\n  return out;\n}\n\nfunction setSession(value) {\n  session = value;\n  try { localStorage.setItem(\"ff_session\", JSON.stringify(value)); } catch {}\n  $(\"auth\").hidden = !!value;\n  $(\"who\").hidden = canvas.hidden = !value;\n  $(\"me\").textContent = value?.username ?? \"\";\n  state = \"ready\";\n  best = 0;\n  reset();\n}\n\nasync function loadBoard() {\n  try {\n    const rows = await api(\"leaderboard\");\n    $(\"board\").replaceChildren(...rows.map(r => {\n      const li = document.createElement(\"li\");\n      li.textContent = r.username;\n      const s = document.createElement(\"span\");\n      s.textContent = r.best_score;\n      li.append(s);\n      return li;\n    }));\n  } catch { $(\"status\").textContent = \"Could not load the leaderboard\"; }\n}\n\nasync function submitScore(value) {\n  try {\n    await api(\"score\", { score: value });\n    $(\"status\").textContent = \"\";\n    await loadBoard();\n  } catch (e) {\n    if (e.status === 401) setSession(null);\n    $(\"status\").textContent = e.message;\n  }\n}\n\n$(\"auth\").addEventListener(\"submit\", async e => {\n  e.preventDefault();\n  try {\n    const action = e.submitter?.value || \"login\";\n    setSession(await api(action, { username: $(\"username\").value.trim(), password: $(\"password\").value }));\n    $(\"password\").value = \"\";\n    $(\"status\").textContent = \"Tap, click or press Space to fly\";\n  } catch (err) { $(\"status\").textContent = err.message; }\n});\n$(\"logout\").addEventListener(\"click\", () => setSession(null));\ncanvas.addEventListener(\"pointerdown\", e => { e.preventDefault(); flap(); });\ndocument.addEventListener(\"keydown\", e => {\n  if (e.code !== \"Space\" || !session || e.target.tagName === \"INPUT\") return;\n  e.preventDefault();\n  if (!e.repeat) flap();\n});\n\nsetSession(session);\nloadBoard();\nrequestAnimationFrame(t => { last = t; loop(t); });\n</script>\n</body>\n</html>\n";
const ADMIN_PAGE = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>Player Admin</title>\n<style>\nbody { margin:0; background:#0f1226; color:#eee; font-family:system-ui,sans-serif; text-align:center; padding:12px; }\ncanvas { width:100%; max-width:400px; border-radius:10px; touch-action:none; cursor:pointer; }\ninput, button { padding:8px; border-radius:6px; border:0; font-size:15px; margin:3px; }\nbutton { background:#ffe066; color:#222; cursor:pointer; }\na { color:#ffe066; }\nol { max-width:300px; margin:8px auto; padding-left:32px; text-align:left; }\nli span { float:right; }\n.table { overflow-x:auto; }\ntable { margin:12px auto; border-collapse:collapse; }\ntd, th { padding:6px; border-bottom:1px solid #333a66; white-space:nowrap; }\ntd input { width:110px; }\n[hidden] { display:none; }\n</style>\n</head>\n<body>\n<h2>Player Admin</h2>\n<form id=\"login\">\n  <input id=\"pass\" type=\"password\" placeholder=\"Admin password\" required>\n  <button>Open</button>\n</form>\n<p id=\"status\"></p>\n<div class=\"table\"><table id=\"list\"></table></div>\n<h3 id=\"title\" hidden>Game history (last 200, Philippine time)</h3>\n<div class=\"table\"><table id=\"history\"></table></div>\n<script>\nconst $ = id => document.getElementById(id);\nlet password = \"\";\n\nasync function api(path, method = \"GET\", data) {\n  const res = await fetch(\"/api/admin/\" + path, {\n    method,\n    headers: { \"Content-Type\": \"application/json\", Authorization: \"Bearer \" + password },\n    body: data && JSON.stringify(data)\n  });\n  const out = await res.json().catch(() => ({}));\n  if (!res.ok) throw new Error(out.error || \"Server error\");\n  return out;\n}\n\nfunction cell(content, tag = \"td\") {\n  const td = document.createElement(tag);\n  td.append(content);\n  return td;\n}\nfunction input(value, type = \"text\") {\n  const el = document.createElement(\"input\");\n  el.type = type;\n  el.value = value;\n  return el;\n}\nfunction button(label, action) {\n  const el = document.createElement(\"button\");\n  el.textContent = label;\n  el.onclick = async () => {\n    try { await action(); } catch (e) { $(\"status\").textContent = e.message; }\n  };\n  return el;\n}\n\nasync function load(message) {\n  const players = await api(\"players\");\n  const head = document.createElement(\"tr\");\n  head.append(...[\"Username\", \"Best\", \"Games\", \"Joined (UTC)\", \"Last played (UTC)\", \"New password\", \"\"]\n    .map(t => cell(t, \"th\")));\n  $(\"list\").replaceChildren(head, ...players.map(p => {\n    const name = input(p.username), score = input(p.best_score, \"number\"), pass = input(\"\", \"password\");\n    pass.autocomplete = \"new-password\";\n    pass.placeholder = \"(unchanged)\";\n    const actions = document.createElement(\"span\");\n    actions.append(\n      button(\"Save\", async () => {\n        await api(\"players/\" + p.id, \"PUT\",\n          { username: name.value.trim(), best_score: Number(score.value), password: pass.value });\n        await load(\"Saved\");\n      }),\n      button(\"Delete\", async () => {\n        if (!confirm(\"Delete \" + p.username + \"?\")) return;\n        await api(\"players/\" + p.id, \"DELETE\");\n        await load(\"Deleted\");\n      })\n    );\n    const tr = document.createElement(\"tr\");\n    tr.append(...[name, score, p.games_played, p.created_at, p.last_played ?? \"never\", pass, actions].map(c => cell(c)));\n    return tr;\n  }));\n  const plays = await api(\"plays\");\n  $(\"title\").hidden = false;\n  $(\"history\").replaceChildren(...[[\"Who\", \"Score\", \"When\"], ...plays.map(g => [g.username, g.score, g.time])]\n    .map((values, i) => {\n      const tr = document.createElement(\"tr\");\n      tr.append(...values.map(v => cell(v, i ? \"td\" : \"th\")));\n      return tr;\n    }));\n  $(\"status\").textContent = message || players.length + \" player(s)\";\n}\n\n$(\"login\").addEventListener(\"submit\", async e => {\n  e.preventDefault();\n  password = $(\"pass\").value;\n  try { await load(); $(\"login\").hidden = true; }\n  catch (err) { $(\"status\").textContent = err.message; }\n});\n</script>\n</body>\n</html>\n";
const TABLES = ["CREATE TABLE IF NOT EXISTS players (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  username TEXT NOT NULL UNIQUE COLLATE NOCASE,\n  password_hash TEXT NOT NULL,\n  salt TEXT NOT NULL,\n  best_score INTEGER NOT NULL DEFAULT 0,\n  games_played INTEGER NOT NULL DEFAULT 0,\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  last_played TEXT\n)", "CREATE TABLE IF NOT EXISTS sessions (\n  token TEXT PRIMARY KEY,\n  player_id INTEGER NOT NULL,\n  expires_at INTEGER NOT NULL\n)", "CREATE TABLE IF NOT EXISTS plays (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  player_id INTEGER NOT NULL,\n  score INTEGER NOT NULL,\n  played_at TEXT NOT NULL DEFAULT (datetime('now'))\n)"];

const json = (data, status = 200) => Response.json(data, { status });
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const randomHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const validName = n => /^[A-Za-z0-9_]{3,12}$/.test(n);
const validPass = p => typeof p === "string" && p.length >= 8 && p.length <= 72;

async function hashPassword(password, salt) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, key, 256));
}

async function startSession(env, id, username) {
  const token = randomHex(32);
  await env.DB.prepare("INSERT INTO sessions (token, player_id, expires_at) VALUES (?, ?, ?)")
    .bind(token, id, Date.now() + 7 * 86400000).run();
  return json({ token, username });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const method = request.method;
    const page = path === "/" ? GAME_PAGE : path === "/admin.html" || path === "/admin" ? ADMIN_PAGE : null;
    if (page) return new Response(page, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    if (!env.DB) return json({ error: "Database not connected: add a D1 binding named DB" }, 500);
    await env.DB.batch(TABLES.map(sql => env.DB.prepare(sql)));
    const db = (sql, ...args) => env.DB.prepare(sql).bind(...args);
    const bearer = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
    let body = {};
    if (method === "POST" || method === "PUT") {
      try { body = (await request.json()) || {}; } catch { return json({ error: "Bad request" }, 400); }
    }

    if (path === "/api/leaderboard" && method === "GET") {
      const { results } = await db(
        "SELECT username, best_score FROM players WHERE best_score > 0 ORDER BY best_score DESC LIMIT 10").all();
      return json(results);
    }

    if (path === "/api/register" && method === "POST") {
      const { username, password } = body;
      if (typeof username !== "string" || !validName(username))
        return json({ error: "Username: 3-12 letters, numbers or _" }, 400);
      if (!validPass(password)) return json({ error: "Password: 8-72 characters" }, 400);
      if (await db("SELECT id FROM players WHERE username = ?", username).first())
        return json({ error: "Username is taken" }, 409);
      const salt = randomHex(16);
      await db("INSERT INTO players (username, password_hash, salt) VALUES (?, ?, ?)",
        username, await hashPassword(password, salt), salt).run();
      const row = await db("SELECT id FROM players WHERE username = ?", username).first();
      return startSession(env, row.id, username);
    }

    if (path === "/api/login" && method === "POST") {
      const { username, password } = body;
      if (typeof username !== "string" || !validPass(password))
        return json({ error: "Wrong username or password" }, 401);
      const p = await db("SELECT * FROM players WHERE username = ?", username).first();
      if (!p || (await hashPassword(password, p.salt)) !== p.password_hash)
        return json({ error: "Wrong username or password" }, 401);
      return startSession(env, p.id, p.username);
    }

    if (path === "/api/score" && method === "POST") {
      const s = await db("SELECT player_id FROM sessions WHERE token = ? AND expires_at > ?",
        bearer, Date.now()).first();
      if (!s) return json({ error: "Please log in again" }, 401);
      const { score } = body;
      if (!Number.isInteger(score) || score < 0 || score > 10000) return json({ error: "Invalid score" }, 400);
      await db("UPDATE players SET best_score = MAX(best_score, ?), games_played = games_played + 1, " +
        "last_played = datetime('now') WHERE id = ?", score, s.player_id).run();
      await db("INSERT INTO plays (player_id, score) VALUES (?, ?)", s.player_id, score).run();
      return json({ ok: true });
    }

    if (path.startsWith("/api/admin/")) {
      if (!env.ADMIN_PASSWORD || bearer !== env.ADMIN_PASSWORD)
        return json({ error: "Wrong admin password" }, 401);

      if (path === "/api/admin/players" && method === "GET") {
        const { results } = await db("SELECT id, username, best_score, games_played, created_at, last_played " +
          "FROM players ORDER BY id DESC").all();
        return json(results);
      }

      if (path === "/api/admin/plays" && method === "GET") {
        const { results } = await db("SELECT p.username, g.score, datetime(g.played_at, '+8 hours') AS time " +
          "FROM plays g JOIN players p ON p.id = g.player_id ORDER BY g.id DESC LIMIT 200").all();
        return json(results);
      }

      const id = Number(path.match(/^\/api\/admin\/players\/(\d+)$/)?.[1]);
      if (id && method === "PUT") {
        const { username, best_score, password } = body;
        if (typeof username !== "string" || !validName(username) ||
            !Number.isInteger(best_score) || best_score < 0 || best_score > 10000)
          return json({ error: "Invalid username or score" }, 400);
        if (password && !validPass(password)) return json({ error: "Password: 8-72 characters" }, 400);
        if (await db("SELECT id FROM players WHERE username = ? AND id != ?", username, id).first())
          return json({ error: "Username is taken" }, 409);
        await db("UPDATE players SET username = ?, best_score = ? WHERE id = ?", username, best_score, id).run();
        if (password) {
          const salt = randomHex(16);
          await db("UPDATE players SET password_hash = ?, salt = ? WHERE id = ?",
            await hashPassword(password, salt), salt, id).run();
          await db("DELETE FROM sessions WHERE player_id = ?", id).run();
        }
        return json({ ok: true });
      }
      if (id && method === "DELETE") {
        await db("DELETE FROM sessions WHERE player_id = ?", id).run();
        await db("DELETE FROM plays WHERE player_id = ?", id).run();
        await db("DELETE FROM players WHERE id = ?", id).run();
        return json({ ok: true });
      }
    }

    return json({ error: "Not found" }, 404);
  }
};
