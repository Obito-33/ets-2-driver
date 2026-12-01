const root = document.getElementById("app");
const ORIGIN = location.origin;
const digits = /^\d{17}$/;

function node(tag, className, text) {
  const value = document.createElement(tag);
  if (className) value.className = className;
  if (text !== undefined) value.textContent = text;
  return value;
}
function button(text, className, action) {
  const value = node("button", className, text);
  value.type = "button";
  if (action) value.addEventListener("click", action);
  return value;
}
async function api(path, options) {
  const response = await fetch(path, { cache: "no-store", ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Could not complete that action.");
  return data;
}
function shell(content, isSignedIn) {
  root.innerHTML = "";
  const header = node("header", "topbar");
  const brand = node("a", "brand", "ROADFOLIO");
  brand.href = "/";
  const nav = node("nav", "topnav");
  const home = node("a", "", "Explore");
  home.href = "/";
  nav.append(home);
  if (isSignedIn) {
    const mine = node("a", "nav-action", "My portfolio");
    mine.href = "/?edit=1";
    nav.append(mine);
  }
  header.append(brand, nav);
  const main = node("main", "page-wrap");
  main.append(content);
  const footer = node("footer", "footer", "Built for drivers. Your public page shows only the details you choose to publish.");
  root.append(header, main, footer);
}
async function start() {
  const path = location.pathname;
  if (path.startsWith("/driver/")) {
    await showPublic(path.slice("/driver/".length));
    return;
  }
  let me = null;
  try { me = await api("/api/me"); } catch {}
  const isSignedIn = Boolean(me && me.steamId);
  if (new URLSearchParams(location.search).get("edit") === "1") {
    if (isSignedIn) showEditor(me);
    else showHome(null, "Sign in with Steam before making a portfolio.");
  } else {
    showHome(me);
  }
}
function showHome(me, notice) {
  const section = node("section", "hero-grid");
  const left = node("div", "hero-copy");
  const eyebrow = node("div", "eyebrow", "A HOME FOR EVERY DRIVER");
  const title = node("h1", "", "Your miles. Your story.");
  const desc = node("p", "intro", "Build a driver portfolio for your ETS2 journey. Add your VTC, favourite truck, routes and achievements, then share one simple link.");
  const cta = node("a", "primary-button", me ? "Edit my portfolio" : "Continue with Steam");
  cta.href = me ? "/?edit=1" : "/auth/steam/start";
  const note = node("p", "quiet", "Steam sign-in verifies which portfolio is yours. No Steam Web API key is needed to create or edit it.");
  left.append(eyebrow, title, desc, cta, note);
  if (notice) {
    const alert = node("div", "notice", notice);
    left.append(alert);
  }
  const right = node("aside", "search-card");
  right.append(node("div", "eyebrow", "FIND A DRIVER"));
  right.append(node("h2", "", "Open a public portfolio"));
  right.append(node("p", "muted", "Enter the driver's 17-digit SteamID64."));
  const form = node("form", "search-form");
  const input = node("input", "text-input");
  input.placeholder = "SteamID64";
  input.inputMode = "numeric";
  input.maxLength = 17;
  input.required = true;
  input.setAttribute("aria-label", "Driver SteamID64");
  const submit = node("button", "primary-button", "View portfolio");
  submit.type = "submit";
  const error = node("div", "form-error");
  form.append(input, submit, error);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const id = input.value.trim();
    if (!digits.test(id)) { error.textContent = "Enter a 17-digit SteamID64."; return; }
    location.href = "/driver/" + id;
  });
  right.append(form);
  right.append(node("div", "divider"));
  right.append(node("div", "small-label", "YOUR PAGE, YOUR CHOICE"));
  right.append(node("p", "muted", "Choose what to show. Your portfolio stays private until you publish it."));
  section.append(left, right);
  shell(section, Boolean(me));
}
function field(form, name, label, value, options) {
  const wrap = node("label", "field");
  wrap.append(node("span", "field-label", label));
  let input;
  if (options && options.multiline) {
    input = node("textarea", "text-input");
    input.rows = options.rows || 3;
  } else {
    input = node("input", "text-input");
    input.type = options && options.type ? options.type : "text";
    if (options && options.max) input.maxLength = options.max;
  }
  input.name = name;
  input.value = value || "";
  if (options && options.placeholder) input.placeholder = options.placeholder;
  wrap.append(input);
  form.append(wrap);
  return input;
}
function showEditor(me) {
  const page = node("section", "editor-page");
  page.append(node("div", "eyebrow", "YOUR DRIVER PORTFOLIO"));
  const heading = node("h1", "", "Make it yours.");
  page.append(heading);
  const subtitle = node("p", "intro", "Only details you enter here appear on your public page.");
  page.append(subtitle);
  const form = node("form", "editor-card");
  const status = node("div", "notice hidden");
  const profile = me.portfolio || {};
  field(form, "displayName", "Driver name *", profile.displayName, { max: 60, placeholder: "How drivers know you" });
  field(form, "tagline", "Short introduction", profile.tagline, { max: 110, placeholder: "A line about your driving" });
  field(form, "bio", "About you", profile.bio, { multiline: true, rows: 5, placeholder: "Your ETS2 story, goals, or driving style" });
  const pair = node("div", "field-pair");
  form.append(pair);
  field(pair, "country", "Country", profile.country, { max: 60 });
  field(pair, "vtc", "VTC / team", profile.vtc, { max: 100 });
  field(form, "favoriteTruck", "Favourite truck", profile.favoriteTruck, { max: 100 });
  field(form, "favoriteRoute", "Favourite route", profile.favoriteRoute, { max: 150 });
  field(form, "achievement", "Proudest achievement", profile.achievement, { max: 300 });
  field(form, "linkUrl", "One link to share (https://)", profile.linkUrl, { max: 300, type: "url", placeholder: "https://…" });
  const publish = node("label", "publish-toggle");
  const checkbox = node("input", "");
  checkbox.type = "checkbox";
  checkbox.checked = Boolean(profile.isPublic);
  const publishText = node("span", "", "Publish my portfolio so anyone with my link can view it.");
  publish.append(checkbox, publishText);
  form.append(publish);
  const actions = node("div", "editor-actions");
  const save = node("button", "primary-button", "Save portfolio");
  save.type = "submit";
  const link = ORIGIN + "/driver/" + me.steamId;
  const preview = node("a", "secondary-button", "Open public page");
  preview.href = link;
  preview.target = "_blank";
  preview.rel = "noopener noreferrer";
  const copy = button("Copy share link", "secondary-button", async () => {
    try { await navigator.clipboard.writeText(link); status.textContent = "Portfolio link copied."; status.classList.remove("hidden"); }
    catch { status.textContent = link; status.classList.remove("hidden"); }
  });
  const logout = button("Sign out", "text-button", async () => {
    try { await api("/api/logout", { method: "POST" }); } finally { location.href = "/"; }
  });
  actions.append(save, preview, copy, logout);
  form.append(status, actions);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    status.classList.add("hidden");
    const values = Object.fromEntries(new FormData(form).entries());
    try {
      const result = await api("/api/portfolio", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: values.displayName,
          tagline: values.tagline,
          bio: values.bio,
          country: values.country,
          vtc: values.vtc,
          favoriteTruck: values.favoriteTruck,
          favoriteRoute: values.favoriteRoute,
          achievement: values.achievement,
          linkUrl: values.linkUrl,
          isPublic: checkbox.checked
        })
      });
      status.textContent = result.portfolio.isPublic ? "Saved and published. Your share link is " + link : "Saved privately. Publish it any time to make the link visible.";
      status.classList.remove("hidden");
    } catch (error) {
      status.textContent = error.message;
      status.classList.remove("hidden");
    }
  });
  page.append(form);
  shell(page, true);
}
async function showPublic(steamId) {
  const page = node("section", "public-page");
  page.append(node("div", "eyebrow", "DRIVER PORTFOLIO"));
  if (!digits.test(steamId)) {
    page.append(node("h1", "", "That profile link is not valid."));
    shell(page, false);
    return;
  }
  try {
    const result = await api("/api/portfolio/" + steamId);
    const p = result.portfolio;
    page.append(node("h1", "", p.displayName || "Driver"));
    if (p.tagline) page.append(node("p", "tagline", p.tagline));
    const idLine = node("div", "profile-id", "SteamID64 · " + result.steamId);
    page.append(idLine);
    if (p.bio) {
      const block = node("section", "public-block");
      block.append(node("h2", "", "About"));
      const copy = node("p", "bio");
      copy.textContent = p.bio;
      block.append(copy);
      page.append(block);
    }
    const details = [
      ["Country", p.country],
      ["VTC / team", p.vtc],
      ["Favourite truck", p.favoriteTruck],
      ["Favourite route", p.favoriteRoute],
      ["Proudest achievement", p.achievement]
    ];
    const list = node("section", "detail-grid");
    details.forEach(item => {
      if (!item[1]) return;
      const card = node("div", "detail-card");
      card.append(node("span", "field-label", item[0]), node("strong", "", item[1]));
      list.append(card);
    });
    if (list.childElementCount) page.append(list);
    if (p.linkUrl) {
      const linkBlock = node("section", "public-block");
      const external = node("a", "secondary-button", "Open driver's link ↗");
      external.href = p.linkUrl;
      external.target = "_blank";
      external.rel = "noopener noreferrer";
      linkBlock.append(external);
      page.append(linkBlock);
    }
    page.append(node("p", "quiet", "Details on this page were added by the driver."));
  } catch (error) {
    page.append(node("h1", "", "Portfolio not available."));
    page.append(node("p", "intro", error.message));
    const create = node("a", "primary-button", "Create your own portfolio");
    create.href = "/auth/steam/start";
    page.append(create);
  }
  shell(page, false);
}
start();