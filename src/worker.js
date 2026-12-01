const APP_ORIGIN = "https://ets-2-driver.jamaltyson378.workers.dev";
const SESSION_SECONDS = 60 * 60 * 24 * 30;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/health") return json({ ok: true, database: Boolean(env.DB), auth: "Steam OpenID" });
      if (url.pathname === "/auth/steam/start" && request.method === "GET") return beginSteamLogin(url);
      if (url.pathname === "/auth/steam/callback" && request.method === "GET") return finishSteamLogin(request, env);
      if (url.pathname === "/api/me" && request.method === "GET") return currentUser(request, env);
      if (url.pathname === "/api/jobs" && request.method === "GET") return listJobs(request, env);
      if (url.pathname === "/api/jobs" && request.method === "POST") return createJob(request, env);
      const deleteJob = url.pathname.match(/^\/api\/jobs\/(\d+)$/);
      if (deleteJob && request.method === "DELETE") return removeJob(request, env, Number(deleteJob[1]));
      if (url.pathname === "/api/portfolio" && request.method === "PUT") return savePortfolio(request, env);
      if (url.pathname === "/api/portfolio" && request.method !== "GET") return json({ error: "Method not allowed." }, 405);
      const publicProfile = url.pathname.match(/^\/api\/portfolio\/(\d{17})$/);
      if (publicProfile && request.method === "GET") return readPortfolio(publicProfile[1], env);
      if (url.pathname === "/api/logout" && request.method === "POST") return logout(request, env);
      if (url.pathname.startsWith("/api/")) return json({ error: "Not found." }, 404);
      return env.ASSETS.fetch(request);
    } catch (error) {
      console.error("Roadlog request failed", error);
      return json({ error: "Something went wrong. Please try again." }, 500);
    }
  }
};

function json(value, status = 200, extra = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra }
  });
}
function redirect(location, cookies = []) {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  for (const cookieValue of cookies) headers.append("Set-Cookie", cookieValue);
  return new Response(null, { status: 303, headers });
}
function cookie(request, name) {
  const all = request.headers.get("Cookie") || "";
  for (const part of all.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return "";
}
function secureCookie(name, value, age) {
  return name + "=" + value + "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" + age;
}
function clearCookie(name) { return secureCookie(name, "", 0); }
function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}
async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
function requireDatabase(env) {
  if (!env.DB) throw new Error("Driver data storage is not connected yet.");
  return env.DB;
}
function beginSteamLogin(url) {
  if (url.origin !== APP_ORIGIN) return json({ error: "Use the official Roadlog site to sign in." }, 400);
  const state = randomToken();
  const callback = APP_ORIGIN + "/auth/steam/callback?state=" + encodeURIComponent(state);
  const params = new URLSearchParams({
    "openid.ns": "http://specs.openid.net/auth/2.0",
    "openid.mode": "checkid_setup",
    "openid.return_to": callback,
    "openid.realm": APP_ORIGIN + "/",
    "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
    "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select"
  });
  return new Response(null, {
    status: 302,
    headers: {
      Location: "https://steamcommunity.com/openid/login?" + params.toString(),
      "Cache-Control": "no-store",
      "Set-Cookie": secureCookie("steam_login_state", state, 600)
    }
  });
}
async function finishSteamLogin(request, env) {
  if (new URL(request.url).origin !== APP_ORIGIN) return json({ error: "Invalid sign-in destination." }, 400);
  const db = requireDatabase(env);
  const url = new URL(request.url);
  const state = url.searchParams.get("state") || "";
  if (!state || state !== cookie(request, "steam_login_state")) return json({ error: "Steam sign-in expired. Please try again." }, 400);

  const expectedReturnTo = APP_ORIGIN + "/auth/steam/callback?state=" + encodeURIComponent(state);
  if (url.searchParams.get("openid.return_to") !== expectedReturnTo) return json({ error: "Steam sign-in response did not match this session." }, 400);

  const claimed = url.searchParams.get("openid.claimed_id") || "";
  const idMatch = claimed.match(/^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/i);
  if (!idMatch) return json({ error: "Steam did not return a valid SteamID." }, 400);
  const steamId = idMatch[1];
  const endpoint = url.searchParams.get("openid.op_endpoint") || "";
  if (!/^https:\/\/steamcommunity\.com\/openid\/(?:login)?\/?$/i.test(endpoint)) return json({ error: "Unexpected Steam sign-in provider." }, 400);

  const responseNonce = url.searchParams.get("openid.response_nonce") || "";
  const nonceTime = Date.parse(responseNonce.slice(0, 20));
  if (!responseNonce || !Number.isFinite(nonceTime) || nonceTime > Date.now() + 30000 || Date.now() - nonceTime > 10 * 60 * 1000) {
    return json({ error: "Steam sign-in response expired. Please try again." }, 400);
  }
  const signedFields = new Set((url.searchParams.get("openid.signed") || "").split(","));
  const requiredSignedFields = ["claimed_id", "identity", "return_to", "response_nonce", "op_endpoint"];
  if (url.searchParams.get("openid.mode") !== "id_res" || !url.searchParams.get("openid.sig") || requiredSignedFields.some(field => !signedFields.has(field))) {
    return json({ error: "Steam sign-in could not be verified." }, 400);
  }
  if ((url.searchParams.get("openid.identity") || "") !== claimed) return json({ error: "Steam account identity did not match the verified account." }, 400);

  const verification = new URLSearchParams();
  for (const [key, value] of url.searchParams.entries()) if (key.startsWith("openid.")) verification.append(key, value);
  verification.set("openid.mode", "check_authentication");
  const result = await fetch("https://steamcommunity.com/openid/login", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "text/plain" },
    body: verification.toString(),
    signal: AbortSignal.timeout(10000)
  });
  const resultText = await result.text();
  if (!result.ok || !/(?:^|\r?\n)is_valid:true(?:\r?\n|$)/.test(resultText)) return json({ error: "Steam could not verify this sign-in. Please try again." }, 401);

  const nonce = await db.prepare("INSERT OR IGNORE INTO steam_openid_nonces (response_nonce, expires_at) VALUES (?, ?)").bind(responseNonce, new Date(Date.now() + 86400000).toISOString()).run();
  if (!nonce.meta || nonce.meta.changes !== 1) return json({ error: "This Steam sign-in response was already used." }, 401);

  const now = new Date().toISOString();
  await db.prepare("INSERT OR IGNORE INTO portfolios (steam_id, updated_at) VALUES (?, ?)").bind(steamId, now).run();
  const sessionToken = randomToken();
  const tokenHash = await sha256(sessionToken);
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  await db.prepare("INSERT INTO portfolio_sessions (token_hash, steam_id, expires_at) VALUES (?, ?, ?)").bind(tokenHash, steamId, expiresAt).run();
  await db.prepare("DELETE FROM portfolio_sessions WHERE expires_at <= ?").bind(now).run();
  await db.prepare("DELETE FROM steam_openid_nonces WHERE expires_at <= ?").bind(now).run();
  return redirect("/", [
    secureCookie("driver_session", sessionToken, SESSION_SECONDS),
    clearCookie("steam_login_state")
  ]);
}
async function getSession(request, env) {
  const token = cookie(request, "driver_session");
  if (!token) return null;
  const db = requireDatabase(env);
  const hash = await sha256(token);
  return db.prepare("SELECT steam_id FROM portfolio_sessions WHERE token_hash = ? AND expires_at > ?").bind(hash, new Date().toISOString()).first();
}
async function currentUser(request, env) {
  const db = requireDatabase(env);
  const session = await getSession(request, env);
  if (!session) return json({ error: "Sign in with Steam to open your logbook." }, 401);
  await recordDailyLogin(db, session.steam_id);
  const profile = await db.prepare("SELECT * FROM portfolios WHERE steam_id = ?").bind(session.steam_id).first();
  const logins = await db.prepare("SELECT login_date FROM driver_daily_logins WHERE steam_id=? ORDER BY login_date DESC LIMIT 366").bind(session.steam_id).all();
  return json({ steamId: session.steam_id, portfolio: publicFields(profile), loginStreak: countLoginStreak(logins.results || []) });
}
async function recordDailyLogin(db, steamId) {
  const today = new Date().toISOString().slice(0, 10);
  await db.prepare("INSERT OR IGNORE INTO driver_daily_logins (steam_id, login_date) VALUES (?, ?)").bind(steamId, today).run();
}
function countLoginStreak(rows) {
  if (!rows.length) return 0;
  let expected = new Date().toISOString().slice(0, 10);
  let streak = 0;
  for (const row of rows) {
    if (row.login_date !== expected) break;
    streak += 1;
    const previous = new Date(expected + "T00:00:00.000Z");
    previous.setUTCDate(previous.getUTCDate() - 1);
    expected = previous.toISOString().slice(0, 10);
  }
  return streak;
}
async function listJobs(request, env) {
  const session = await getSession(request, env);
  if (!session) return json({ error: "Sign in with Steam to view your job log." }, 401);
  const db = requireDatabase(env);
  const today = new Date().toISOString().slice(0, 10);
  const [rows, summary] = await Promise.all([
    db.prepare("SELECT id, origin, destination, cargo, truck, distance_km AS distanceKm, income, fuel_cost AS fuelCost, toll_cost AS tollCost, ferry_cost AS ferryCost, repair_cost AS repairCost, net_profit AS netProfit, completed_on AS completedOn, created_at AS createdAt FROM driver_jobs WHERE steam_id=? ORDER BY completed_on DESC, id DESC LIMIT 100").bind(session.steam_id).all(),
    db.prepare("SELECT COUNT(*) AS deliveryCount, COALESCE(SUM(distance_km),0) AS distanceKm, COALESCE(SUM(income),0) AS income, COALESCE(SUM(fuel_cost+toll_cost+ferry_cost+repair_cost),0) AS expenses, COALESCE(SUM(net_profit),0) AS netProfit, COALESCE(SUM(CASE WHEN completed_on=? THEN 1 ELSE 0 END),0) AS todayJobs FROM driver_jobs WHERE steam_id=?").bind(today, session.steam_id).first()
  ]);
  return json({ jobs: rows.results || [], summary });
}
async function createJob(request, env) {
  if (request.headers.get("Origin") !== APP_ORIGIN) return json({ error: "This save request did not come from the logbook site." }, 403);
  if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) return json({ error: "Send job details as JSON." }, 415);
  const session = await getSession(request, env);
  if (!session) return json({ error: "Sign in with Steam before adding a job." }, 401);
  const bodyText = await request.text();
  if (bodyText.length > 8000) return json({ error: "Job details are too long." }, 413);
  let body;
  try { body = JSON.parse(bodyText); } catch { return json({ error: "Job details are not valid JSON." }, 400); }
  const data = {
    origin: clean(body.origin, 80), destination: clean(body.destination, 80), cargo: clean(body.cargo, 100), truck: clean(body.truck, 100),
    distanceKm: Number(body.distanceKm), income: Number(body.income), fuelCost: Number(body.fuelCost || 0), tollCost: Number(body.tollCost || 0),
    ferryCost: Number(body.ferryCost || 0), repairCost: Number(body.repairCost || 0), completedOn: clean(body.completedOn, 10)
  };
  const amounts = [data.distanceKm, data.income, data.fuelCost, data.tollCost, data.ferryCost, data.repairCost];
  if (!data.origin || !data.destination || !data.cargo) return json({ error: "Add the route and cargo details." }, 400);
  if (!amounts.every(Number.isFinite) || data.distanceKm <= 0 || amounts.slice(1).some(value => value < 0)) return json({ error: "Distance must be above zero and costs/income cannot be negative." }, 400);
  if (data.distanceKm > 100000 || amounts.slice(1).some(value => value > 1000000000)) return json({ error: "Check the distance and money amounts; one of them is unusually high." }, 400);
  const deliveryDate = new Date(data.completedOn + "T00:00:00.000Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.completedOn) || Number.isNaN(deliveryDate.getTime()) || deliveryDate.toISOString().slice(0, 10) !== data.completedOn) return json({ error: "Choose a valid delivery date." }, 400);
  const netProfit = data.income - data.fuelCost - data.tollCost - data.ferryCost - data.repairCost;
  const result = await requireDatabase(env).prepare(
    "INSERT INTO driver_jobs (steam_id, origin, destination, cargo, truck, distance_km, income, fuel_cost, toll_cost, ferry_cost, repair_cost, net_profit, completed_on) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(session.steam_id, data.origin, data.destination, data.cargo, data.truck, data.distanceKm, data.income, data.fuelCost, data.tollCost, data.ferryCost, data.repairCost, netProfit, data.completedOn).run();
  return json({ ok: true, id: result.meta?.last_row_id, netProfit }, 201);
}
async function removeJob(request, env, id) {
  if (request.headers.get("Origin") !== APP_ORIGIN) return json({ error: "This request did not come from the logbook site." }, 403);
  const session = await getSession(request, env);
  if (!session) return json({ error: "Sign in before removing a job." }, 401);
  const result = await requireDatabase(env).prepare("DELETE FROM driver_jobs WHERE id=? AND steam_id=?").bind(id, session.steam_id).run();
  if (!result.meta || result.meta.changes !== 1) return json({ error: "That job was not found in your logbook." }, 404);
  return json({ ok: true });
}
async function savePortfolio(request, env) {
  if (request.headers.get("Origin") !== APP_ORIGIN) return json({ error: "This save request did not come from the Roadlog site." }, 403);
  if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) return json({ error: "Send profile details as JSON." }, 415);
  const db = requireDatabase(env);
  const session = await getSession(request, env);
  if (!session) return json({ error: "Sign in with Steam before saving." }, 401);
  const bodyText = await request.text();
  if (bodyText.length > 12000) return json({ error: "Portfolio content is too long." }, 413);
  let body;
  try { body = JSON.parse(bodyText); } catch { return json({ error: "Portfolio content is not valid JSON." }, 400); }

  const data = {
    displayName: clean(body.displayName, 60),
    tagline: clean(body.tagline, 110),
    bio: clean(body.bio, 1000),
    country: clean(body.country, 60),
    vtc: clean(body.vtc, 100),
    favoriteTruck: clean(body.favoriteTruck, 100),
    favoriteRoute: clean(body.favoriteRoute, 150),
    achievement: clean(body.achievement, 300),
    linkUrl: clean(body.linkUrl, 300),
    isPublic: body.isPublic === true
  };
  if (!data.displayName) return json({ error: "Add a driver name before saving." }, 400);
  if (data.linkUrl && !/^https:\/\/[^\s]+$/i.test(data.linkUrl)) return json({ error: "The portfolio link must start with https://." }, 400);
  const now = new Date().toISOString();
  await db.prepare(
    "UPDATE portfolios SET display_name=?, tagline=?, bio=?, country=?, vtc=?, favorite_truck=?, favorite_route=?, achievement=?, link_url=?, is_public=?, updated_at=? WHERE steam_id=?"
  ).bind(data.displayName, data.tagline, data.bio, data.country, data.vtc, data.favoriteTruck, data.favoriteRoute, data.achievement, data.linkUrl, data.isPublic ? 1 : 0, now, session.steam_id).run();
  const profile = await db.prepare("SELECT * FROM portfolios WHERE steam_id=?").bind(session.steam_id).first();
  return json({ steamId: session.steam_id, portfolio: publicFields(profile) });
}
async function readPortfolio(steamId, env) {
  const db = requireDatabase(env);
  const profile = await db.prepare("SELECT * FROM portfolios WHERE steam_id=? AND is_public=1").bind(steamId).first();
  if (!profile) return json({ error: "This driver portfolio is not public yet." }, 404);
  return json({ steamId, portfolio: publicFields(profile) });
}
async function logout(request, env) {
  const session = await getSession(request, env);
  if (session) {
    const token = cookie(request, "driver_session");
    await requireDatabase(env).prepare("DELETE FROM portfolio_sessions WHERE token_hash=?").bind(await sha256(token)).run();
  }
  return json({ ok: true }, 200, { "Set-Cookie": clearCookie("driver_session") });
}
function clean(value, max) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }
function publicFields(row) {
  if (!row) return null;
  return {
    displayName: row.display_name || "",
    tagline: row.tagline || "",
    bio: row.bio || "",
    country: row.country || "",
    vtc: row.vtc || "",
    favoriteTruck: row.favorite_truck || "",
    favoriteRoute: row.favorite_route || "",
    achievement: row.achievement || "",
    linkUrl: row.link_url || "",
    isPublic: Boolean(row.is_public),
    updatedAt: row.updated_at || ""
  };
}
