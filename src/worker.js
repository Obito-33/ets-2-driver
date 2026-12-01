const STEAM = "https://api.steampowered.com";
const CACHE_SECONDS = 300;
const APP_IDS = { ets2: 227300, ats: 270880 };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") return json({ ok: true, integrations: { steam: Boolean(env.STEAM_API_KEY), truckersmp: true, trucklinemp: true, haulmp: false } });
    if (url.pathname === "/api/driver") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      try { return await driver(url, env, ctx); }
      catch (error) { return json({ error: error.message || "Unable to retrieve this driver." }, error.status || 500); }
    }
    return env.ASSETS.fetch(request);
  }
};

async function driver(url, env, ctx) {
  const raw = (url.searchParams.get("id") || "").trim();
  if (!raw || raw.length > 300) return json({ error: "Enter a SteamID64 or Steam profile URL." }, 400);
  const identity = await resolveSteam(raw, env);
  if (!identity.ok) return json({ error: identity.error }, identity.status || 400);
  const steamId = identity.steamId;
  const key = new Request(new URL("/api/driver?id=" + steamId + "&cacheVersion=2", url.origin), requestHeaders(url));
  const cache = caches.default;
  const cached = await cache.match(key);
  if (cached) return cached;

  const [steam, truckersmp, trucklinemp] = await Promise.all([
    getSteamProfile(steamId, env),
    getTruckersMP(steamId),
    getTrucklineMP(steamId, env)
  ]);
  const result = {
    queriedAt: new Date().toISOString(),
    steamId,
    steam,
    truckersmp,
    trucklinemp,
    haulmp: { status: "pending", message: "No supported public API integration is configured." }
  };
  const response = json(result, 200, { "Cache-Control": "public, max-age=300" });
  ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}

function requestHeaders(url) { return { headers: { Accept: "application/json" } }; }
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });
}

async function resolveSteam(input, env) {
  let steamId = input;
  const profile = input.match(/steamcommunity\.com\/(?:profiles|id)\/([^/?#]+)/i);
  if (profile) {
    const [, value] = profile;
    if (/^\d{17}$/.test(value)) steamId = value;
    else return resolveVanity(value, env);
  } else if (/^\d{17}$/.test(input)) {
    steamId = input;
  } else if (/^[a-zA-Z0-9_-]{2,64}$/.test(input)) {
    return resolveVanity(input, env);
  } else {
    return { ok: false, status: 400, error: "Use a 17-digit SteamID64 or a Steam profile URL." };
  }
  return { ok: true, steamId };
}

async function resolveVanity(vanity, env) {
  if (!env.STEAM_API_KEY) return { ok: false, status: 400, error: "Without a Steam API key, search by the 17-digit SteamID64. Vanity URLs cannot be resolved." };
  const data = await fetchJson(STEAM + "/ISteamUser/ResolveVanityURL/v1/?key=" + encodeURIComponent(env.STEAM_API_KEY) + "&vanityurl=" + encodeURIComponent(vanity));
  const response = data?.response;
  if (response?.success !== 1 || !/^\d{17}$/.test(response.steamid || "")) return { ok: false, status: 404, error: "That Steam vanity URL could not be resolved." };
  return { ok: true, steamId: response.steamid };
}

async function getSteamProfile(steamId, env) {
  if (!env.STEAM_API_KEY) return { status: "pending", source: "Steam Web API", message: "Skipped because no Steam API key is configured. Multiplayer platform searches still run by SteamID64." };
  try {
    const key = encodeURIComponent(env.STEAM_API_KEY);
    const [summaryData, gamesData] = await Promise.all([
      fetchJson(STEAM + "/ISteamUser/GetPlayerSummaries/v2/?key=" + key + "&steamids=" + steamId),
      fetchJson(STEAM + "/IPlayerService/GetOwnedGames/v1/?key=" + key + "&steamid=" + steamId + "&include_appinfo=true")
    ]);
    const player = summaryData?.response?.players?.[0];
    if (!player) return { status: "not_found", source: "Steam Web API", message: "No public Steam summary was returned. The profile may be private or unavailable." };
    const games = gamesData?.response?.games || [];
    const libraryVisible = player.communityvisibilitystate === 3 || games.length > 0;
    const ets = games.find(game => game.appid === APP_IDS.ets2);
    const ats = games.find(game => game.appid === APP_IDS.ats);
    const game = item => item ? { owned: true, playtimeMinutes: item.playtime_forever ?? null, lastPlayed: item.rtime_last_played ? new Date(item.rtime_last_played * 1000).toISOString() : null } : libraryVisible ? { owned: false, playtimeMinutes: null, lastPlayed: null } : { owned: null, playtimeMinutes: null, lastPlayed: null };
    return {
      status: "connected", source: "Steam Web API", id: player.steamid, username: player.personaname,
      avatar: player.avatarfull, profileUrl: player.profileurl, visibility: player.communityvisibilitystate,
      createdAt: player.timecreated ? new Date(player.timecreated * 1000).toISOString() : null,
      onlineState: player.personastate === 1 ? "online" : player.personastate === 0 ? "offline" : "unknown",
      games: { ets2: game(ets), ats: game(ats) }
    };
  } catch (error) {
    return { status: "unavailable", source: "Steam Web API", message: safeMessage(error) };
  }
}

async function getTruckersMP(steamId) {
  try {
    const data = await fetchJson("https://api.truckersmp.com/v2/player/" + encodeURIComponent(steamId), { "User-Agent": "JESUSTYSON-ETS2-Driver-Tracker/1.0 (+https://github.com/Obito-33/ets-2-driver)" });
    const p = data?.response;
    if (!data?.error && p) return {
      status: "connected", source: "TruckersMP API", id: p.id ?? null, username: p.name ?? null,
      steamId: p.steamID64 ?? steamId, profileUrl: p.id ? "https://truckersmp.com/user/" + p.id : null,
      registeredAt: p.joinDate ?? null, lastOnline: p.lastOnline ?? null,
      online: typeof p.online === "boolean" ? p.online : null,
      totalKilometres: p.totalKm ?? null, bans: Array.isArray(p.bans) ? p.bans : null,
      vtc: p.vtc ?? null, history: Array.isArray(p.vtcHistory) ? p.vtcHistory : null
    };
    return { status: "not_found", source: "TruckersMP API", message: "No public TruckersMP profile was returned." };
  } catch (error) { return { status: "unavailable", source: "TruckersMP API", message: error.status === 403 ? "TruckersMP returned HTTP 403. Its security layer is blocking this server-side request; the official API is temporarily unavailable to this deployment." : safeMessage(error) }; }
}

async function getTrucklineMP(steamId, env) {
  try {
    const headers = {};
    if (env.TRUCKLINEMP_API_KEY) headers.Authorization = "Bearer " + env.TRUCKLINEMP_API_KEY;
    const base = "https://api.trucklinemp.com";
    const profileResponse = await fetchJson(base + "/users/steam/" + encodeURIComponent(steamId), headers);
    const p = profileResponse?.user;
    if (!p) return { status: "not_found", source: "TrucklineMP Public API", message: "No public TrucklineMP profile was returned." };
    const id = p.id ?? p.handle ?? p.webId;
    const [vtcs, game, achievements, bans] = await Promise.all([
      fetchJson(base + "/users/" + encodeURIComponent(id) + "/vtcs", headers).catch(() => null),
      fetchJson(base + "/users/" + encodeURIComponent(id) + "/game-stats", headers).catch(() => null),
      fetchJson(base + "/users/" + encodeURIComponent(id) + "/achievements", headers).catch(() => null),
      fetchJson(base + "/users/" + encodeURIComponent(id) + "/bans", headers).catch(() => null)
    ]);
    const stats = game?.visible ? game.stats : null;
    return {
      status: "connected", source: "TrucklineMP Public API", id, webId: p.webId ?? null,
      username: p.name ?? p.handle ?? null, steamId: p.steamId ?? steamId,
      profileUrl: p.handle ? "https://trucklinemp.com/user/" + encodeURIComponent(p.handle) : null,
      registeredAt: p.createdAt ?? null, gameVisible: game?.visible === true,
      totalKilometres: stats?.totals?.distanceMeters != null ? stats.totals.distanceMeters / 1000 : null,
      drivingSeconds: stats?.totals?.secondsDriving ?? null,
      onlineSeconds: stats?.totals?.secondsOnline ?? null,
      sessions: stats?.totals?.sessions ?? null, firstSeenAt: stats?.totals?.firstSeenAt ?? null,
      lastActivity: stats?.totals?.lastSeenAt ?? null, online: stats?.online ?? null,
      statistics: stats?.totals ?? null, activityDays: stats?.days ?? [], vtc: p.vtc ?? null,
      history: vtcs?.memberships ?? (p.vtc ? [p.vtc] : []),
      achievements: achievements?.achievements ?? null,
      bans: bans ? { active: bans.active, pastCount: bans.pastCount, history: bans.history } : null,
      sourceLinks: { liveMap: game?.showOnMap ? "https://trucklinemp.com/map" : null }
    };
  } catch (error) { return { status: "unavailable", source: "TrucklineMP Public API", message: safeMessage(error) }; }
}

async function fetchJson(target, headers = {}) {
  const response = await fetch(target, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(8000) });
  if (response.status === 404) return { error: true, status: 404 };
  if (response.status === 429) throw Object.assign(new Error("Source rate limit reached. Try again in a few minutes."), { status: 429 });
  if (!response.ok) throw Object.assign(new Error("Source returned HTTP " + response.status + "."), { status: response.status });
  return response.json();
}
function safeMessage(error) { return error?.name === "TimeoutError" ? "Source request timed out." : error?.message || "Source unavailable."; }
