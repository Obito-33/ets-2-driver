const $ = id => document.getElementById(id);
let current = null;
const platforms = [
  {key:"steam",name:"Steam",symbol:"◈",profile:d=>d.steam?.profileUrl},
  {key:"truckersmp",name:"TruckersMP",symbol:"◌",profile:d=>d.truckersmp?.profileUrl},
  {key:"trucklinemp",name:"TrucklineMP",symbol:"▧",profile:d=>d.trucklinemp?.profileUrl},
  {key:"haulmp",name:"HaulMP",symbol:"◇",profile:()=>null}
];
function nav() {
  const id = location.hash.replace("#","") || "home";
  document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id===id));
  document.querySelectorAll(".nav-link").forEach(a=>a.classList.toggle("active",a.getAttribute("href")==="#"+id));
  $("pageTitle").textContent = (document.querySelector(`.nav-link[href="#${id}"]`)?.textContent || "OVERVIEW").trim().toUpperCase();
  $("navigation").classList.remove("open");
}
window.addEventListener("hashchange",nav); nav();
$("menuToggle").addEventListener("click",()=>$("navigation").classList.toggle("open"));
$("searchForm").addEventListener("submit",async e=>{
  e.preventDefault(); const input=$("driverInput").value.trim(); $("searchError").hidden=true;
  if(!input){showError("Enter a SteamID64 or Steam profile URL.");return}
  $("loader").hidden=false;
  try{
    const response=await fetch("/api/driver?id="+encodeURIComponent(input),{cache:"no-store"});
    const data=await response.json();
    if(!response.ok) throw new Error(data.error||"Search failed.");
    current=data; saveHistory(data.steamId); render(data); location.hash="#profile";
  }catch(err){showError(err.message||"Unable to load driver data. Check the connection and try again.")}
  finally{$("loader").hidden=true}
});
function showError(message){$("searchError").textContent=message;$("searchError").hidden=false}
function saveHistory(id){let items=JSON.parse(localStorage.getItem("driverSearchHistory")||"[]");items=[id,...items.filter(x=>x!==id)].slice(0,6);localStorage.setItem("driverSearchHistory",JSON.stringify(items));renderHistory()}
function renderHistory(){const items=JSON.parse(localStorage.getItem("driverSearchHistory")||"[]");$("history").innerHTML=items.length?items.map(x=>`<div class="history-item" data-id="${esc(x)}">${esc(x)}</div>`).join(""):'<span class="muted">No searches yet</span>';document.querySelectorAll(".history-item").forEach(el=>el.onclick=()=>{$("driverInput").value=el.dataset.id;$("searchForm").requestSubmit()})}
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const date=v=>v?new Date(v).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}):"DATA UNAVAILABLE";
const hours=m=>Number.isFinite(Number(m))? (Number(m)/60).toFixed(1)+" hrs":"DATA UNAVAILABLE";
const val=v=>v===null||v===undefined||v===""?"DATA UNAVAILABLE":typeof v==="object"?esc(JSON.stringify(v)):esc(v);
const statusLabel=s=>s==="connected"?"CONNECTED":s==="not_found"?"NOT FOUND":s==="pending"?"INTEGRATION PENDING":"API UNAVAILABLE";
renderHistory();
function render(d){
  $("lastUpdated").textContent="LOOKUP · "+new Date(d.queriedAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
  $("ovEts").textContent=hours(d.steam?.games?.ets2?.playtimeMinutes);
  $("ovAts").textContent=hours(d.steam?.games?.ats?.playtimeMinutes);
  $("ovTmpKm").textContent=d.truckersmp?.totalKilometres!=null?Number(d.truckersmp.totalKilometres).toLocaleString()+" km":"—";
  $("ovTlKm").textContent=d.trucklinemp?.totalKilometres!=null?Number(d.trucklinemp.totalKilometres).toLocaleString()+" km":"—";
  $("profileContent").innerHTML=profileHtml(d);
  $("platformCards").innerHTML=platforms.map(p=>platformHtml(p,d)).join("");
  $("steamContent").innerHTML=steamHtml(d.steam,d.steamId);
  $("tmpContent").innerHTML=tmpHtml(d.truckersmp);
  $("tlContent").innerHTML=tlHtml(d.trucklinemp);
  $("vtcContent").innerHTML=vtcHtml(d);
  $("timelineContent").innerHTML=timelineHtml(d);
  $("miniTimeline").innerHTML=timelineItems(d,true);
  $("apiStatus").textContent="RESPONDING";
}
function profileHtml(d){const s=d.steam||{};return `<div class="identity">${s.avatar?`<img src="${esc(s.avatar)}" alt="">`:'<div class="platform-symbol">◈</div>'}<div><h3>${val(s.username||"Steam driver")}</h3><a target="_blank" rel="noreferrer" href="${esc(s.profileUrl||"https://steamcommunity.com/profiles/"+d.steamId)}">STEAM PROFILE ↗</a><div class="identity-meta"><span>STEAMID64 · ${esc(d.steamId)}</span><span>ACCOUNT CREATED · ${dateShort(s.createdAt)}</span><span>STEAM · ${statusLabel(s.status)}</span></div></div></div><div class="detail-row" style="margin-top:18px"><span>Driver records</span><span>Steam, TruckersMP, TrucklineMP</span></div><p class="muted">Profile details and game availability depend on Steam privacy settings and API access.</p>`}
function dateShort(v){return v?new Date(v).toLocaleDateString():"DATA UNAVAILABLE"}
function platformHtml(p,d){const x=d[p.key]||{};const state=p.key==="haulmp"?"pending":x.status;const prof=p.profile(d);return `<div class="platform-card"><div class="platform-symbol">${p.symbol}</div><div><strong>${p.name}</strong><small>${esc(x.username||x.id||x.message||"No public profile matched")}</small></div><span class="status-pill ${state==="connected"?"":state==="pending"?"err":"off"}">${statusLabel(state)}</span>${prof?`<a class="text-link" href="${esc(prof)}" target="_blank" rel="noreferrer" aria-label="Open ${p.name} profile">↗</a>`:""}</div>`}
function card(title,rows){return `<div class="detail-card"><h3>${title}</h3>${rows.map(([k,v])=>`<div class="detail-row"><span>${k}</span><span>${v}</span></div>`).join("")}</div>`}
function steamHtml(s,id){if(!s||s.status!=="connected")return card("Steam Web API",[["Status",statusLabel(s?.status)],["Details",esc(s?.message||"Search for a driver to load Steam data.")],["SteamID64",esc(id||"DATA UNAVAILABLE")]]);return card("Steam account",[["Username",val(s.username)],["SteamID64",val(s.id)],["Profile",s.profileUrl?`<a target="_blank" rel="noreferrer" href="${esc(s.profileUrl)}">Open profile ↗</a>`:"DATA UNAVAILABLE"],["Account created",date(s.createdAt)],["Online state",val(s.onlineState)],["Profile visibility",s.visibility===3?"Public":val(s.visibility)]])+card("Game library · recorded playtime",[["Euro Truck Simulator 2",s.games.ets2.owned===true?hours(s.games.ets2.playtimeMinutes):s.games.ets2.owned===false?"Not listed in public library":"DATA UNAVAILABLE · library visibility is restricted"],["ETS2 last played",date(s.games.ets2.lastPlayed)],["American Truck Simulator",s.games.ats.owned===true?hours(s.games.ats.playtimeMinutes):s.games.ats.owned===false?"Not listed in public library":"DATA UNAVAILABLE · library visibility is restricted"],["ATS last played",date(s.games.ats.lastPlayed)],["Interpretation","Steam recorded playtime, not verified driving hours"]])}
function tmpHtml(x){if(!x||x.status!=="connected")return card("TruckersMP API",[["Status",statusLabel(x?.status)],["Details",esc(x?.message||"DATA UNAVAILABLE")]]);return card("TruckersMP driver",[["Username",val(x.username)],["Player ID",val(x.id)],["SteamID64",val(x.steamId)],["Registration",date(x.registeredAt)],["Last online",date(x.lastOnline)],["Live status",x.online===true?"Online":x.online===false?"Offline":"DATA UNAVAILABLE"],["Total kilometres",x.totalKilometres!=null?Number(x.totalKilometres).toLocaleString()+" km":"DATA UNAVAILABLE"],["Public bans",x.bans==null?"DATA UNAVAILABLE":Array.isArray(x.bans)?x.bans.length:val(x.bans)],["Current VTC",x.vtc?val(x.vtc.name||x.vtc):"DATA UNAVAILABLE"]])}
function tlHtml(x){if(!x||x.status!=="connected")return card("TrucklineMP Public API",[["Status",statusLabel(x?.status)],["Details",esc(x?.message||"DATA UNAVAILABLE")]]);const s=x.statistics||{};return card("TrucklineMP driver",[["Username",val(x.username)],["Player ID",val(x.id)],["SteamID64",val(x.steamId)],["Registration",date(x.registeredAt)],["First recorded activity",date(x.firstSeenAt)],["Last activity",date(x.lastActivity)],["Live status",x.online?.since?"Online since "+date(x.online.since):"DATA UNAVAILABLE"],["Driving distance",x.totalKilometres!=null?Number(x.totalKilometres).toLocaleString(undefined,{maximumFractionDigits:1})+" km":"DATA UNAVAILABLE"],["Recorded driving time",x.drivingSeconds!=null?(x.drivingSeconds/3600).toFixed(1)+" hrs":"DATA UNAVAILABLE"],["Recorded online time",x.onlineSeconds!=null?(x.onlineSeconds/3600).toFixed(1)+" hrs":"DATA UNAVAILABLE"],["Sessions",val(x.sessions)],["Stats visibility",x.gameVisible?"Public":x.gameVisible===false?"Private or unavailable":"DATA UNAVAILABLE"],["VTC role",x.vtc?val(x.vtc.role):"DATA UNAVAILABLE"],["Achievements",x.achievements?x.achievements.length:"DATA UNAVAILABLE"],["Public ban history",x.bans?val(x.bans.pastCount)+" past":"DATA UNAVAILABLE"]])+activityChartHtml(x)}
function activityChartHtml(x){const days=Array.isArray(x.activityDays)?x.activityDays.slice(-14):[];if(!days.length)return card("Driving activity · recent days",[["Chart","DATA UNAVAILABLE · no dated daily statistics returned"]]);const max=Math.max(1,...days.map(d=>Number(d.distanceMeters)||0));const bars=days.map(d=>`<div class="chart-col" title="${esc(d.day)} · ${((Number(d.distanceMeters)||0)/1000).toFixed(1)} km"><i style="height:${Math.max(3,((Number(d.distanceMeters)||0)/max)*100)}%"></i><small>${esc(String(d.day).slice(5))}</small></div>`).join("");return `<div class="detail-card activity-chart"><h3>TrucklineMP distance · recent days</h3><div class="chart-bars">${bars}</div><div class="chart-caption">Daily distance in kilometres · TrucklineMP public driving statistics</div></div>`}
function vtcRecords(d){const all=[];for(const [platform,x] of [["TruckersMP",d.truckersmp],["TrucklineMP",d.trucklinemp]]){if(!x||x.status!=="connected")continue;const history=x.history;if(Array.isArray(history))history.forEach(h=>all.push({platform,...h}));if(x.vtc)all.push({platform,name:x.vtc.name||x.vtc.tag||x.vtc,role:x.vtc.role,joinedAt:x.vtc.joinDate,current:true})}return all}
function vtcHtml(d){const all=vtcRecords(d);return all.length?all.map(v=>`<div class="detail-row"><span>${val(v.name||v.vtcName||"VTC")}</span><span>${val(v.platform)} · ${v.current===true?"CURRENT":val(v.status||"STATUS UNAVAILABLE")} · ${dateShort(v.joinedAt||v.joinDate)}</span></div>`).join(""):'<div class="empty-state compact"><b>DATA UNAVAILABLE</b><small>No VTC memberships were returned by connected public APIs. Former memberships are not inferred.</small></div>'}
function timelineItems(d,mini=false){const events=[];if(d.steam?.createdAt)events.push({date:d.steam.createdAt,label:"Steam account created",source:"Steam Web API"});if(d.steam?.games?.ets2?.lastPlayed)events.push({date:d.steam.games.ets2.lastPlayed,label:"Last recorded ETS2 play",source:"Steam Web API · playtime is not driving time"});for(const [label,x] of [["TruckersMP registration",d.truckersmp],["TrucklineMP registration",d.trucklinemp]])if(x?.registeredAt)events.push({date:x.registeredAt,label,source:x.source});for(const v of vtcRecords(d)){if(v.joinedAt||v.joinDate)events.push({date:v.joinedAt||v.joinDate,label:"Joined VTC · "+(v.name||v.vtcName||"VTC"),source:v.platform});if(v.leaveDate||v.leftAt)events.push({date:v.leaveDate||v.leftAt,label:"Left VTC · "+(v.name||v.vtcName||"VTC"),source:v.platform})}for(const [label,x] of [["TruckersMP last online",d.truckersmp],["TrucklineMP last activity",d.trucklinemp]])if(x?.lastOnline||x?.lastActivity)events.push({date:x.lastOnline||x.lastActivity,label,source:x.source});if(d.trucklinemp?.firstSeenAt)events.push({date:d.trucklinemp.firstSeenAt,label:"First recorded TrucklineMP activity",source:d.trucklinemp.source});events.sort((a,b)=>new Date(b.date)-new Date(a.date));if(!events.length)return '<div class="timeline-list"><div class="timeline-item unavailable"><b>No dated activity records</b><small>DATA UNAVAILABLE · Sources returned no timestamped events.</small></div><div class="timeline-item unavailable"><b>First ETS2 activity</b><small>DATA UNAVAILABLE · Steam does not expose an exact first play date.</small></div></div>';return '<div class="timeline-list">'+events.slice(0,mini?4:100).map(e=>`<div class="timeline-item"><time>${date(e.date)}</time><b>${esc(e.label)}</b><small>ACTUAL DATA · ${esc(e.source)}</small></div>`).join("")+'</div>'}
function timelineHtml(d){return timelineItems(d,false)}
async function health(){try{const r=await fetch("/api/health");const x=await r.json();$("apiStatus").textContent=x.ok?"READY":"UNAVAILABLE"}catch{$("apiStatus").textContent="UNAVAILABLE"}}
health();
