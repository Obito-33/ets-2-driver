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
  const brand = node("a", "brand", "ROADLOG");
  brand.href = "/";
  const nav = node("nav", "topnav");
  const home = node("a", "", "Explore");
  home.href = "/";
  nav.append(home);
  if (isSignedIn) {
    const mine = node("a", "nav-action", "My logbook");
    mine.href = "/";
    const portfolio = node("a", "nav-action", "Portfolio");
    portfolio.href = "/?edit=1";
    nav.append(mine, portfolio);
    const signOut = button("Sign out", "text-button nav-signout", async () => {
      try { await api("/api/logout", { method: "POST" }); } finally { location.href = "/"; }
    });
    nav.append(signOut);
  } else {
    const signIn = node("a", "nav-action", "Steam sign in");
    signIn.href = "/auth/steam/start";
    nav.append(signIn);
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
  } else if (isSignedIn) {
    showDashboard(me);
  } else {
    showHome(me);
  }
}
function showHome(me, notice) {
  const section = node("section", "hero-grid");
  const left = node("div", "hero-copy");
  const eyebrow = node("div", "eyebrow", "YOUR ETS2 DRIVING, IN ONE PLACE");
  const title = node("h1", "", "Every delivery. Every cost. Clear profit.");
  const desc = node("p", "intro", "Keep a simple daily log of your ETS2 jobs. Track routes, fuel, tolls, repairs and see what each delivery really earned.");
  const cta = node("a", "primary-button", "Continue with Steam");
  cta.href = "/auth/steam/start";
  const note = node("p", "quiet", "Steam sign-in is only used to identify your logbook. No Steam Web API key is needed.");
  left.append(eyebrow, title, desc, cta, note);
  if (notice) {
    const alert = node("div", "notice", notice);
    left.append(alert);
  }
  const right = node("aside", "search-card");
  right.append(node("div", "eyebrow", "YOUR DAILY LOGBOOK"));
  right.append(node("h2", "", "A clearer picture of every trip"));
  const benefits = node("ul", "benefit-list");
  ["Record route, cargo and distance", "Add fuel, toll, ferry and repair costs", "See gross income and net profit", "Build a daily driving streak"].forEach(item => benefits.append(node("li", "", item)));
  right.append(benefits);
  section.append(left, right);
  shell(section, Boolean(me));
}
async function showDashboard(me) {
  const page = node("section", "dashboard-page");
  const jobsResult = await api("/api/jobs").catch(error => ({ jobs: [], error: error.message }));
  const jobs = jobsResult.jobs || [];
  const summary = jobsResult.summary || {};
  const today = new Date().toISOString().slice(0, 10);
  page.append(node("div", "eyebrow", "YOUR ETS2 DAILY LOGBOOK"));
  const heading = node("div", "dashboard-heading");
  const headline = node("div", "");
  headline.append(node("h1", "", "Welcome back, driver."), node("p", "intro", "Add a delivery to see what you earned after the costs."));
  const streak = node("div", "streak-card");
  streak.append(node("span", "field-label", "DAILY LOGIN STREAK"), node("strong", "", String(me.loginStreak || 0) + (me.loginStreak === 1 ? " day" : " days")), node("small", "", "Open your logbook each day to keep it going"));
  heading.append(headline, streak);
  page.append(heading);
  if (jobsResult.error) page.append(node("div", "notice log-error", jobsResult.error));
  const stats = node("div", "log-stats");
  [
    ["TODAY'S JOBS", String(summary.todayJobs || 0), "deliveries logged today"],
    ["DELIVERIES", Number(summary.deliveryCount || 0).toLocaleString(), "all jobs in your logbook"],
    ["DISTANCE", Number(summary.distanceKm || 0).toLocaleString(undefined, { maximumFractionDigits: 1 }) + " km", "all recorded jobs"],
    ["GROSS INCOME", money(summary.income), "before trip costs"],
    ["TRIP COSTS", money(summary.expenses), "fuel, tolls, ferry and repairs"],
    ["NET PROFIT", money(summary.netProfit), "after recorded costs"]
  ].forEach(([label, value, caption]) => {
    const card = node("article", "log-stat");
    card.append(node("span", "field-label", label), node("strong", "", value), node("small", "", caption));
    stats.append(card);
  });
  page.append(stats);

  const columns = node("div", "log-columns");
  const formPanel = node("section", "log-panel");
  formPanel.append(node("div", "eyebrow", "ADD A DELIVERY"), node("h2", "", "Log a completed job"));
  const form = node("form", "job-form");
  const message = node("div", "notice hidden");
  const fieldPair = node("div", "field-pair");
  addJobField(fieldPair, "origin", "Pickup city", "text", "", true);
  addJobField(fieldPair, "destination", "Destination city", "text", "", true);
  form.append(fieldPair);
  addJobField(form, "cargo", "Cargo", "text", "");
  addJobField(form, "truck", "Truck (optional)", "text", "");
  const numbers = node("div", "field-pair");
  addJobField(numbers, "distanceKm", "Distance (km)", "number", "", true);
  addJobField(numbers, "income", "Job income (€)", "number", "", true);
  form.append(numbers);
  const costs = node("div", "cost-grid");
  addJobField(costs, "fuelCost", "Fuel (€)", "number", "0");
  addJobField(costs, "tollCost", "Tolls (€)", "number", "0");
  addJobField(costs, "ferryCost", "Ferry (€)", "number", "0");
  addJobField(costs, "repairCost", "Repairs (€)", "number", "0");
  form.append(costs);
  addJobField(form, "completedOn", "Delivery date", "date", today, true);
  const estimate = node("p", "profit-preview", "Estimated net profit: €0.00");
  form.append(estimate);
  form.addEventListener("input", () => {
    const value = name => Number(form.elements[name].value || 0);
    estimate.textContent = "Estimated net profit: " + money(value("income") - value("fuelCost") - value("tollCost") - value("ferryCost") - value("repairCost"));
  });
  form.append(message);
  const save = node("button", "primary-button", "Save delivery");
  save.type = "submit";
  form.append(save);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    message.classList.add("hidden");
    const values = Object.fromEntries(new FormData(form).entries());
    for (const key of ["distanceKm", "income", "fuelCost", "tollCost", "ferryCost", "repairCost"]) values[key] = Number(values[key] || 0);
    save.disabled = true;
    save.textContent = "Saving…";
    try {
      await api("/api/jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
      showDashboard(me);
    } catch (error) {
      message.textContent = error.message;
      message.classList.remove("hidden");
      save.disabled = false;
      save.textContent = "Save delivery";
    }
  });
  formPanel.append(form);
  const history = node("section", "log-panel history-panel");
  history.append(node("div", "eyebrow", "RECENT DELIVERIES"), node("h2", "", "Your job history"));
  if (!jobs.length) {
    history.append(node("div", "empty-log", "Your delivery history will appear here after you save your first job."));
  } else {
    const list = node("div", "job-list");
    jobs.slice(0, 12).forEach(job => {
      const row = node("article", "job-row");
      const route = node("div", "job-route");
      route.append(node("strong", "", job.origin + " → " + job.destination), node("small", "", job.cargo + (job.truck ? " · " + job.truck : "")));
      const details = node("div", "job-numbers");
      details.append(node("span", "", Number(job.distanceKm).toLocaleString() + " km"), node("strong", job.netProfit < 0 ? "loss" : "profit", money(job.netProfit)), node("small", "", formatDate(job.completedOn)));
      const remove = button("Delete", "remove-job", async () => {
        if (!window.confirm("Delete this delivery from your logbook?")) return;
        try { await api("/api/jobs/" + job.id, { method: "DELETE" }); showDashboard(me); }
        catch (error) { window.alert(error.message); }
      });
      details.append(remove);
      row.append(route, details);
      list.append(row);
    });
    history.append(list, node("p", "history-note", "Showing your 100 most recent deliveries. Summary cards include all saved jobs."));
  }
  columns.append(formPanel, history);
  page.append(columns);
  shell(page, true);
}
function addJobField(parent, name, label, type, value, required) {
  const wrap = node("label", "field");
  wrap.append(node("span", "field-label", label));
  const input = node("input", "text-input");
  input.name = name;
  input.type = type;
  input.value = value;
  input.required = Boolean(required);
  if (type === "number") { input.min = "0"; input.step = "0.01"; }
  wrap.append(input);
  parent.append(wrap);
  return input;
}
function money(value) { return "€" + Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function formatDate(value) { return new Date(value + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); }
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
    const actions = node("div", "portfolio-actions");
    const download = button("Download PDF", "secondary-button download-pdf", () => {
      const previousTitle = document.title;
      document.title = (p.displayName || "Driver") + " - ETS2 Driver Portfolio";
      window.addEventListener("afterprint", () => { document.title = previousTitle; }, { once: true });
      window.print();
    });
    actions.append(download);
    page.append(actions);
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
