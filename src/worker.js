const APP_ORIGIN = "https://ets-2-driver.jamaltyson378.workers.dev";
const SESSION_SECONDS = 60 * 60 * 24 * 30;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/health") return json({ ok: true, portfolios: Boolean(env.PORTFOLIOS), auth: "Steam OpenID" });
      if (url.pathname === "/auth/steam/start" && request.method === "GET") return beginSteamLogin(url);
      if (url.pathname === "/auth/steam/callback" && request.method === "GET") return finishSteamLogin(request, env);
      if (url.pathname === "/api/me" && request.method === "GET") return currentUser(request, env);
      if (url.pathname === "/api/portfolio" && request.method === "PUT") return savePortfolio(request, env);
      if (url.pathname === "/api/portfolio" && request.method !== "GET") return json({ error: "Method not allowed." }, 405);
      const publicProfile = url.pathname.match(/^\/api\/portfolio\/(\d{17})$/);
      if (publicProfile && request.method === "GET") return readPortfolio(publicProfile[1], env);
      if (url.pathname === "/api/logout" && request.method === "POST") return logout(request, env);
      if (url.pathname.startsWith("/api/")) return json({ error: "Not found." }, 404);
      return env.ASSETS.fetch(request);
    } catch (error) {
      return json({ error: error?.message || "Something went wrong." }, 500);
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
  if (!env.PORTFOLIOS) throw new Error("Portfolio storage is not connected yet.");
  return env.PORTFOLIOS;
}
function beginSteamLogin(url) {
  if (url.origin !== APP_ORIGIN) return json({ error: "Use the official portfolio site to sign in." }, 400);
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
  if (url.searchParams.get("openid.mode") !== "id_res" || !url.searchParams.get("openid.sig") || !url.searchParams.get("openid.signed")) {
    return json({ error: "Steam sign-in could not be verified." }, 400);
  }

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
  return redirect("/?edit=1", [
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
  if (!session) return json({ error: "Sign in with Steam to manage your portfolio." }, 401);
  const profile = await db.prepare("SELECT * FROM portfolios WHERE steam_id = ?").bind(session.steam_id).first();
  return json({ steamId: session.steam_id, portfolio: publicFields(profile) });
}
async function savePortfolio(request, env) {
  if (request.headers.get("Origin") !== APP_ORIGIN) return json({ error: "This save request did not come from the portfolio site." }, 403);
  if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) return json({ error: "Send portfolio details as JSON." }, 415);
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