/* Footballs & Flagons league site. Renders every page from data/league.json (built by scripts/build_data.py). */
(async function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const f1 = n => n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const f2 = n => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const store = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) {} } };

  let D;
  try {
    const r = await fetch("data/league.json", { cache: "no-cache" });
    if (!r.ok) throw new Error(r.status);
    D = await r.json();
  } catch (e) {
    $("loading").outerHTML = '<p class="err">The league data didn\'t load. Refresh the page to try again.</p>';
    return;
  }
  $("loading").remove();

  const O = D.owners, C = D.current, CT = D.content, R = D.records;
  const first = n => n.split(" ")[0];
  const crest = o => `<span class="crest" style="background:${(O[o] || {}).color || "#5a5a62"}">${esc((O[o] || {}).initials || "?")}</span>`;
  const who = (o, sub) => `<span class="tm">${crest(o)}<span><b>${esc(o)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span></span>`;
  const rec = r => `${r.w}–${r.l}${r.t ? "–" + r.t : ""}`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  $("tagline").textContent = `Fantasy Football League · Est. ${CT.founded}`;
  $("updated").textContent = "Updated " + new Date(D.generated).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  /* ---------- current season: seeding ---------- */
  const S = C ? C.standings : [];
  const top5 = S.filter(r => r.seed && r.seed <= 5).sort((a, b) => a.seed - b.seed);
  const outside = S.filter(r => !r.seed || r.seed > 5);
  const race = [...outside].sort((a, b) => b.pf - a.pf);
  const fifth = top5[4];
  const gb = r => { const g = ((fifth.w - r.w) + (r.l - fifth.l)) / 2; return g <= 0 ? "—" : g };
  const seedCell = r => `<span class="seed${r.seed === 6 ? " six" : r.seed ? "" : " none"}">${r.seed || "–"}</span>`;
  const divWinners = new Set(top5.slice(0, 3).map(r => r.owner));
  const teamOf = o => (S.find(r => r.owner === o) || {}).team || "";

  /* ---------- hero ---------- */
  // playoffs mode: on once the regular season is complete in the data and the reveal time has passed
  const poLive = !!D.playoffs && Date.now() >= Date.parse(CT.playoffsRevealAt || 0);
  // championship week: the semifinals are final
  const champWeek = poLive && D.games.some(g => g[0] === D.playoffs.year && g[1] === D.playoffs.weeks[1] && g[2] === "P");
  const champ = R.champions[0];
  const champTitles = R.champions.filter(c => c.owner === champ.owner).map(c => c.y).sort();
  const wkLabel = poLive ? `${D.playoffs.year} Postseason · Weeks ${D.playoffs.weeks[0]}–${D.playoffs.weeks[2]}`
    : C ? `${C.year} Season · ${C.lastWeek ? "Through Week " + C.lastWeek : "Preseason"}` : `${D.completedThrough} Season complete`;
  $("heroIn").innerHTML = `
    <div>
      <div class="eyebrow">${wkLabel}</div>
      ${poLive ? `<h1>${champWeek ? "It's Championship Week." : "The Playoffs Have Arrived"}</h1>
      <p>${champWeek ? "Who will take home glory?" : "Glory is within reach!"} Check out the new Playoffs page to see how the final battle will be fought.</p>
      <div class="ctas"><a class="btn" href="#playoffs">The Playoffs</a><a class="btn ghost" href="#records">Record books</a></div>`
      : `<h1>The Trojan War is Upon Us</h1>
      <p>The official hub of the Footballs &amp; Flagons Fantasy Football League. Standings, the playoff race, rivalries and every record since the league went to 12 teams.</p>
      <div class="ctas"><a class="btn" href="#season" data-tab="tab-po">Playoff picture</a><a class="btn ghost" href="#records">Record books</a></div>`}
    </div>
    <div class="champ">
      <div class="yr">Reigning champion · ${champ.y}</div>
      <div class="nm">${esc(champ.owner)}</div>
      <div class="meta">${esc(champ.team)} · ${champ.rec} regular season${champ.game ? ` · beat ${esc(champ.ru)} ${f2(champ.game.ws)}–${f2(champ.game.ls)}` : ""}</div>
      <div class="meta">${champTitles.length > 1 ? `${champTitles.length} titles (${champTitles.join(", ")})` : "1st title"}</div>
    </div>`;
  document.querySelectorAll('[data-tab]').forEach(a => a.addEventListener("click", () => showTab(a.dataset.tab)));

  /* ---------- home ---------- */
  const recOf = o => { const r = S.find(x => x.owner === o); return r ? rec(r) : "" };
  const matchRow = (g, scores) => `<div class="match">${who(g.a, scores ? teamOf(g.a) : `${teamOf(g.a)} · ${recOf(g.a)}`)}
    <span class="sc">${scores ? `${f2(g.as)}<br>${f2(g.bs)}` : '<span class="vs">vs</span>'}</span>
    <span class="tm r"><span style="text-align:right"><b>${esc(g.b)}</b><small>${esc(scores ? teamOf(g.b) : `${teamOf(g.b)} · ${recOf(g.b)}`)}</small></span>${crest(g.b)}</span></div>`;
  if (C) {
    $("upTitle").textContent = C.upcoming.length ? `Week ${C.nextWeek} matchups` : "Regular season complete";
    $("upSub").textContent = C.upcoming.length ? "Records through last week" : "";
    $("homeUpcoming").innerHTML = C.upcoming.map(g => matchRow(g, false)).join("") || '<p class="empty">The playoffs are underway.</p>';
    $("lastTitle").textContent = C.lastWeek ? `Week ${C.lastWeek} results` : "Last week";
    $("homeLast").innerHTML = C.lastResults.map(g => {
      const aw = g.as > g.bs;
      return `<div class="match">${who(g.a, teamOf(g.a))}<span class="sc"><span class="${aw ? "" : "eq"}">${f2(g.as)}</span><br><span class="${aw ? "eq" : ""}">${f2(g.bs)}</span></span>
        <span class="tm r"><span style="text-align:right"><b>${esc(g.b)}</b><small>${esc(teamOf(g.b))}</small></span>${crest(g.b)}</span></div>`;
    }).join("") || '<p class="empty">No games played yet.</p>';
    $("homePoSub").textContent = `Through Week ${C.lastWeek}`;
    $("homeStand").innerHTML = `<thead><tr><th class="c">Seed</th><th class="l">Owner</th><th>W–L</th><th>PF</th></tr></thead><tbody>${[...top5, race[0]].filter(Boolean).map(r => `<tr><td class="c">${seedCell(r)}</td><td class="l">${who(r.owner, r.team)}</td><td>${rec(r)}</td><td>${f1(r.pf)}</td></tr>`).join("")}</tbody>`;
    const p1 = C.power[0];
    $("homePR").innerHTML = `${who(p1.owner, p1.team)}<p style="margin:10px 0 14px">${esc(CT.powerNotes[p1.owner] || `${p1.w}–${p1.l} with a ${p1.apW}–${p1.apL} all-play record and ${f1(p1.pf)} points.`)}</p><a class="btn" href="#power">Full rankings</a>`;
  }
  /* ---------- matchup of the week (banner under the main banner) ---------- */
  const M = C && C.motw;
  if (M) {
    const sA = S.find(r => r.owner === M.a), sB = S.find(r => r.owner === M.b);
    const pA = C.power.find(p => p.owner === M.a), pB = C.power.find(p => p.owner === M.b);
    const games = D.games.filter(g => (g[3] === M.a && g[5] === M.b) || (g[3] === M.b && g[5] === M.a))
      .map(g => g[3] === M.a ? { y: g[0], wk: g[1], t: g[2], a: g[4], b: g[6] } : { y: g[0], wk: g[1], t: g[2], a: g[6], b: g[4] })
      .sort((x, y) => x.y - y.y || x.wk - y.wk);
    const wA = games.filter(g => g.a > g.b).length, wB = games.filter(g => g.b > g.a).length;
    const ptsA = games.reduce((s, g) => s + g.a, 0), ptsB = games.reduce((s, g) => s + g.b, 0);
    const post = games.filter(g => g.t !== "R"), postA = post.filter(g => g.a > g.b).length, postB = post.filter(g => g.b > g.a).length;
    const pair = r => [r.owner, r.ru].sort().join("|") === [M.a, M.b].sort().join("|");
    const gameName = g => {
      const lastOfYear = !games.some(x => x.y === g.y && x.t === g.t && x.wk > g.wk);
      if (g.t === "P" && lastOfYear && R.champions.some(r => r.y === g.y && pair(r))) return `${g.y} Championship`;
      if (g.t === "C" && lastOfYear && R.tropny.some(r => r.y === g.y && pair(r))) return `${g.y} Tropny final`;
      return g.t === "R" ? `Week ${g.wk}, ${g.y}` : `${g.y} ${g.t === "P" ? "Playoffs" : "Consolation"}, Wk ${g.wk}`;
    };
    const last = games[games.length - 1];
    const margin = games.length ? (ptsA - ptsB) / games.length : 0;
    const side = (s, r) => `<div class="side${r ? " r" : ""}">${crest(s.owner)}<div class="who"><div class="nm">${esc(s.owner)}</div><div class="tmn">${esc(s.team)}</div>
      <div class="rec">${rec(s)}${s.seed ? ` · Seed ${s.seed}` : ""} · ${esc(s.div)}</div></div></div>`;
    const cA = O[M.a].color, cB = O[M.b].color, fA = first(M.a), fB = first(M.b);
    $("motw").innerHTML = `<div class="in">
      <div class="top"><div class="eyebrow" id="motw-lbl">Matchup of the Week · Week ${M.wk}</div>
        <div class="why">Best combined all-play record this week · <b>${pA.apW + pB.apW}–${pA.apL + pB.apL}</b></div></div>
      <div class="vs">${side(sA)}
        <div class="proj"><div class="lbl">Projected score</div>${M.projA != null ? `<div class="sc">${f1(M.projA)}<span>VS</span>${f1(M.projB)}</div>` : '<div class="sc">—</div>'}</div>
        ${side(sB, true)}</div>
      ${M.winA != null ? `<div class="edge" role="img" aria-label="Projected win chance: ${esc(fA)} ${Math.round(M.winA * 100)}%, ${esc(fB)} ${100 - Math.round(M.winA * 100)}%"><i style="width:${M.winA * 100}%;background:${cA}"></i><i style="flex:1;background:${cB}"></i></div>
      <div class="edge-lbl"><span>${esc(fA)} ${Math.round(M.winA * 100)}%</span><span>Projected win chance</span><span>${100 - Math.round(M.winA * 100)}% ${esc(fB)}</span></div>` : ""}
      <div class="series"><div class="lbl">All-time series</div>
        ${games.length ? `<div class="tally" role="img" aria-label="${esc(fA)} ${wA}, ${esc(fB)} ${wB}"><span class="n" style="color:${cA}">${wA}</span><div class="tbar"><i style="width:${wA / (wA + wB || 1) * 100}%;background:${cA}"></i><i style="flex:1;background:${cB}"></i></div><span class="n" style="color:${cB}">${wB}</span></div>
        <div class="facts"><span><em>Points</em>${f2(ptsA)}–${f2(ptsB)}</span><span><em>Avg margin</em>${margin >= 0 ? esc(fA) : esc(fB)} +${f2(Math.abs(margin))}</span>
          <span><em>Postseason</em>${post.length ? `${postA}–${postB}` : "None"}</span>
          <span><em>Last</em>${gameName(last)}, ${last.a > last.b ? `${esc(fA)} ${f2(last.a)}–${f2(last.b)}` : `${esc(fB)} ${f2(last.b)}–${f2(last.a)}`}</span></div>`
        : `<div class="facts" style="justify-content:flex-start"><span>First ever meeting</span></div><div></div>`}
      </div></div>`;
  }

  const latest = CT.changelog[0];
  const lab = { add: ["p-add", "Added"], chg: ["p-chg", "Changed"], rem: ["p-rem", "Removed"] };
  $("homeRule").innerHTML = `<p class="sub" style="margin:0 0 10px;font-size:13px">${esc(latest.label)}</p>${latest.items.slice(0, 3).map(i => `<p style="margin:0 0 10px"><span class="pill ${lab[i[0]][0]}">${lab[i[0]][1]}</span> ${esc(i[1])}</p>`).join("")}<p style="margin:14px 0 0"><a class="btn" href="#rules">Open rulebook</a></p>`;

  /* ---------- season ---------- */
  if (C) {
    $("seasonEyebrow").textContent = `${C.year} season · through Week ${C.lastWeek} of ${C.regWeeks}`;
    $("seasonTable").innerHTML = `<thead><tr><th>Owner</th><th class="c">Seed</th><th class="l hide-sm">Div</th><th>W–L</th><th>PF</th><th class="hide-sm">PA</th><th class="hide-sm">Diff</th><th>Strk</th></tr></thead><tbody>${S.map((r, k) => `<tr><td><span class="tm"><span class="rk">${k + 1}</span>${crest(r.owner)}<span><b>${esc(r.owner)}</b><small>${esc(r.team)}</small></span></span></td><td class="c">${seedCell(r)}</td><td class="l hide-sm">${esc(r.div)}</td><td>${rec(r)}</td><td>${f1(r.pf)}</td><td class="hide-sm">${f1(r.pa)}</td><td class="hide-sm">${(r.pf >= r.pa ? "+" : "") + f1(r.pf - r.pa)}</td><td>${r.streak}</td></tr>`).join("")}</tbody>`;

    const statusPill = r => r.seed <= 3 ? `<span class="pill p-div">Leading ${esc(r.div)}${r.seed <= 2 ? " · Bye" : ""}</span>` : '<span class="pill p-in">In · Record</span>';
    const bubble = outside.slice(0, 3);
    $("poTop").innerHTML = `<thead><tr><th class="c">Seed</th><th class="l">Owner</th><th class="l hide-sm">Div</th><th>W–L</th><th>PF</th><th class="l">Status</th></tr></thead><tbody>
      ${top5.map(r => `<tr><td class="c">${seedCell(r)}</td><td class="l">${who(r.owner, r.team)}</td><td class="l hide-sm">${esc(r.div)}</td><td>${rec(r)}</td><td>${f1(r.pf)}</td><td class="l">${statusPill(r)}</td></tr>`).join("")}
      <tr class="sep"><td colspan="6">On the bubble · games back of the 5th seed</td></tr>
      ${bubble.map(r => `<tr><td class="c">${seedCell(r)}</td><td class="l">${who(r.owner, r.team)}</td><td class="l hide-sm">${esc(r.div)}</td><td>${rec(r)} <small class="sub">(${gb(r)} GB)</small></td><td>${f1(r.pf)}</td><td class="l">${r.seed === 6 ? '<span class="pill p-six">Holds 6th seed</span>' : '<span class="pill p-bub">Bubble</span>'}</td></tr>`).join("")}</tbody>`;
    $("poSix").innerHTML = `<thead><tr><th class="c">#</th><th class="l">Owner</th><th>PF</th><th>Behind</th><th>W–L</th><th class="l">Status</th></tr></thead><tbody>${race.map((r, i) => `<tr class="${i === 0 ? "lead" : ""}"><td class="c"><span class="rk">${i + 1}</span></td><td class="l">${who(r.owner, r.team)}</td><td class="pts">${f1(r.pf)}</td><td>${i ? "−" + f1(race[0].pf - r.pf) : "—"}</td><td>${rec(r)}</td><td class="l">${i === 0 ? '<span class="pill p-six">6th seed</span>' : i < 3 ? '<span class="pill p-bub">Chasing</span>' : '<span class="pill p-out">Long shot</span>'}</td></tr>`).join("")}</tbody>`;
    const t1 = top5[0], divRival = S.filter(r => r.div === t1.div)[1], lead = race[0], chase = race[1];
    const gap = divRival ? ((t1.w - divRival.w) + (divRival.l - t1.l)) / 2 : 0;
    $("snap").innerHTML = `
      <div><span class="l">Top seed</span><span class="v">${esc(t1.owner)}</span><span class="w">${rec(t1)} · ${gap > 0 ? `leads the ${esc(t1.div)} by ${plural(gap, "game")}` : `tied atop the ${esc(t1.div)}, ahead on points`}</span></div>
      <div><span class="l">Last spot in by record</span><span class="v">${esc(fifth.owner)}</span><span class="w">${rec(fifth)} · 5th seed with ${f1(fifth.pf)} PF</span></div>
      <div class="gold"><span class="l">6th seed leader</span><span class="v">${esc(lead.owner)}</span><span class="w">${f1(lead.pf)} PF${chase ? ` · ${f1(lead.pf - chase.pf)} ahead of ${esc(chase.owner)}` : ""}</span></div>`;
  }
  const tabs = [...document.querySelectorAll('[role="tab"][aria-controls^="pane"]')];
  function showTab(id) { tabs.forEach(t => { const on = t.id === id; t.setAttribute("aria-selected", on); $(t.getAttribute("aria-controls")).hidden = !on }); store.set("ffTab", id) }
  tabs.forEach(t => t.onclick = () => showTab(t.id));
  const savedTab = store.get("ffTab"); if (savedTab && $(savedTab)) showTab(savedTab);

  /* ---------- power rankings ---------- */
  if (C) {
    $("prEyebrow").textContent = `Week ${C.lastWeek} edition · ${C.year}`;
    const pw = C.powerWeights, pct = v => Math.round(v * 100) + "%";
    $("prExplain").textContent = `Each team's score blends four things: all-play record (${pct(pw.allPlay)}), how its roster projects for the rest of the regular season (${pct(pw.projection)}), its average score over the last 3 weeks (${pct(pw.last3)}) and its actual win % (${pct(pw.winPct)}). ` +
      (C.projWeeks ? `Projections use ESPN's weekly player projections for Weeks ${C.projWeeks[0]}–${C.projWeeks[1]}, starting each team's best possible lineup every week.` : "");
    $("prList").innerHTML = C.power.map((p, i) => `<div class="pr"><div class="n">${i + 1}</div><div>${who(p.owner, p.team)}
      <div class="rec" style="margin-top:6px">${p.w}–${p.l} · all-play ${p.apW}–${p.apL} · last 3 avg ${f1(p.last3)}${p.ros != null ? ` · projected ${f1(p.ros)}/wk` : ""}</div>${CT.powerNotes[p.owner] ? `<p>${esc(CT.powerNotes[p.owner])}</p>` : ""}</div>
      <div class="mv ${p.move > 0 ? "up" : p.move < 0 ? "dn" : "eq"}">${p.move > 0 ? "▲ " + p.move : p.move < 0 ? "▼ " + (-p.move) : "— 0"}</div></div>`).join("");
  }

  /* ---------- record books ---------- */
  $("recEyebrow").textContent = `${D.firstSeason} – ${D.completedThrough}`;
  const cell = (o, team) => `<td class="l">${who(o, team)}</td>`;
  const games13 = r => r.games && r.games < 14 ? '<span class="note-i" title="13-game regular season">13 G</span>' : "";
  const gameScore = g => !g ? "—" : `${f2(g.ws)}–${f2(g.ls)}${g.note ? ` <span class="note-i" title="${esc(g.note)}">${g.adjusted ? "Special ruling" : "2 games"}</span>` : ""}`;
  const star = r => r.note ? `<span title="${esc(r.note)}" style="cursor:help">*</span>` : "";
  const kindTag = x => x.kind === "Regular season" ? "" : ` <span class="note-i" title="${esc(x.kind)}">${x.kind === "Playoff bye" ? "Bye" : x.kind === "Playoffs" ? "PO" : "Cons."}</span>`;
  const books = [
    { id: "champs", grp: "Postseason", name: "League champions", note: "Championship game results, newest first.",
      head: ["Year", "Champion", "Runner-up", "Score"], hideSm: [2], rows: R.champions.map(r => ({ o: [r.owner, r.ru], h: `<td>${r.y}</td>${cell(r.owner, r.team)}<td class="l hide-sm">${esc(r.ru)}</td><td>${gameScore(r.game)}</td>` })),
      hero: () => { const c = {}; R.champions.forEach(r => c[r.owner] = (c[r.owner] || []).concat(r.y)); const [o, ys] = Object.entries(c).sort((a, b) => b[1].length - a[1].length)[0]; return { l: "Most titles", nm: o, meta: ys.sort().join(", "), v: ys.length, u: ys.length > 1 ? "Championships" : "Championship" } } },
    { id: "tropny", grp: "Postseason", name: "Tropny winners", note: "The Tropny goes to the consolation bracket winner (7th place), awarded since 2021. Rematches are decided by combined score.",
      head: ["Year", "Tropny winner", "Runner-up", "Score"], hideSm: [2], rows: R.tropny.map(r => ({ o: [r.owner, r.ru], h: `<td>${r.y}</td>${cell(r.owner, r.team)}<td class="l hide-sm">${esc(r.ru || "")}</td><td>${gameScore(r.game)}</td>` })),
      hero: () => { const c = {}; R.tropny.forEach(r => c[r.owner] = (c[r.owner] || []).concat(r.y)); const [o, ys] = Object.entries(c).sort((a, b) => b[1].length - a[1].length)[0]; return { l: "Most Tropnys", nm: o, meta: ys.sort().join(", "), v: ys.length, u: ys.length > 1 ? "Tropnys" : "Tropny" } } },
    { id: "toilet", grp: "Postseason", name: "Toilet Bowl", note: "The last-place “prize”, for the team that finished 12th.",
      head: ["Year", "Last place", "W–L", "Points for"], hideSm: [3], rows: R.toilet.map(r => ({ o: [r.owner], h: `<td>${r.y}</td>${cell(r.owner, r.team)}<td>${r.rec}</td><td class="hide-sm">${f2(r.pf)}</td>` })),
      hero: () => { const r = R.toilet[0]; return { l: "Most recent", nm: r.owner, meta: `${r.team} · ${r.y} · ${r.rec}`, v: r.y, u: "Season" } } },
    { id: "hiSeason", grp: "Scoring highs", name: "Most points in a season", note: "Regular season points for, top 10. 2019 and 2020 had one fewer game.",
      head: ["#", "Owner", "Season", "W–L", "Points"], hideSm: [3], rows: R.hiSeason.map((r, i) => ({ o: [r.owner], h: `<td><span class="rk">${i + 1}</span></td>${cell(r.owner, r.team)}<td>${r.y}${games13(r)}</td><td class="hide-sm">${r.rec}</td><td class="pts">${f2(r.v)}</td>` })),
      hero: () => { const r = R.hiSeason[0]; return { l: "Record", nm: r.owner, meta: `${r.team} · ${r.y} · ${r.rec}`, v: f2(r.v), u: "Points" } } },
    { id: "hiGame", grp: "Scoring highs", name: "Most points in a game", note: "Every game counts, including the postseason and scores posted during a playoff bye.",
      head: ["#", "Owner", "Season", "Week", "Opponent", "Points"], hideSm: [4], rows: R.hiGame.map((r, i) => ({ note: r.note, o: [r.owner, r.opp], h: `<td><span class="rk">${i + 1}</span></td>${cell(r.owner, r.team)}<td>${r.y}</td><td>${r.wk}${kindTag(r)}</td><td class="l hide-sm">${esc(r.opp || "—")}</td><td class="pts">${f2(r.v)}${star(r)}</td>` })),
      hero: () => { const r = R.hiGame[0]; return { l: "Record", nm: r.owner, meta: `${r.team} · Week ${r.wk}, ${r.y}${r.opp ? " vs " + r.opp : ""}`, v: f2(r.v), u: "Points" } } },
    { id: "loGame", grp: "Scoring lows", name: "Fewest points in a game", note: "Lowest single-game scores, regular season and postseason.",
      head: ["#", "Owner", "Season", "Week", "Opponent", "Points"], hideSm: [4], rows: R.loGame.map((r, i) => ({ note: r.note, o: [r.owner, r.opp], h: `<td><span class="rk">${i + 1}</span></td>${cell(r.owner, r.team)}<td>${r.y}</td><td>${r.wk}${kindTag(r)}</td><td class="l hide-sm">${esc(r.opp)}</td><td class="pts">${f2(r.v)}${star(r)}</td>` })),
      hero: () => { const r = R.loGame[0]; return { l: "Record low", nm: r.owner, meta: `${r.team} · Week ${r.wk}, ${r.y} vs ${r.opp}`, v: f2(r.v), u: "Points" } } },
    { id: "hiAgainst", grp: "Scoring lows", name: "Most points against in a season", note: "The toughest schedules in league history. Regular season points against, top 10.",
      head: ["#", "Owner", "Season", "W–L", "Points against"], hideSm: [3], rows: R.hiAgainst.map((r, i) => ({ o: [r.owner], h: `<td><span class="rk">${i + 1}</span></td>${cell(r.owner, r.team)}<td>${r.y}${games13(r)}</td><td class="hide-sm">${r.rec}</td><td class="pts">${f2(r.v)}</td>` })),
      hero: () => { const r = R.hiAgainst[0]; return { l: "Record", nm: r.owner, meta: `${r.team} · ${r.y} · ${r.rec}`, v: f2(r.v), u: "Points against" } } },
    { id: "allTime", grp: "All-time", name: "All-time standings", custom: true,
      note: `Regular season only, ${D.firstSeason}–${D.completedThrough}. Default order: playoff appearances, then championship appearances, high-score titles, division titles and championships.`,
      hero: () => { const r = [...D.allTime].sort((a, b) => b.ch - a.ch || b.w / (b.w + b.l) - a.w / (a.w + a.l))[0]; return { l: "Most championships", nm: r.owner, meta: `${plural(r.ch, "title")} in ${r.szn} seasons · ${r.w}–${r.l} · ${r.po} playoff trips`, v: r.ch, u: "Championships" } } },
  ];
  let grp = "";
  $("cats").innerHTML = books.map(b => { const g = b.grp !== grp ? `<div class="grp">${(grp = b.grp)}</div>` : ""; return g + `<button role="tab" data-id="${b.id}" aria-selected="false">${b.name}</button>` }).join("");
  $("catsel").innerHTML = books.map(b => `<option value="${b.id}">${b.name}</option>`).join("");
  const ownerNames = Object.keys(O).sort();
  $("recTeam").innerHTML = `<option value="">All owners</option>` + ownerNames.map(o => `<option>${esc(o)}</option>`).join("");
  let cur = books.some(b => b.id === store.get("ffBook")) ? store.get("ffBook") : "champs";
  function drawBook() {
    const b = books.find(x => x.id === cur), tf = $("recTeam").value;
    $("cats").querySelectorAll("button").forEach(x => x.setAttribute("aria-selected", x.dataset.id === cur)); $("catsel").value = cur;
    const h = b.hero();
    $("holder").innerHTML = `<div class="holder"><div><div class="l">${b.name} · ${h.l}</div><div class="nm">${esc(h.nm)}</div><div class="meta">${esc(h.meta)}</div></div><div class="v">${h.v}<small>${h.u}</small></div></div>`;
    $("recNote").textContent = b.note;
    $("recTeamLbl").hidden = $("recPanel").hidden = $("recFoot").hidden = !!b.custom; $("atBox").hidden = !b.custom;
    store.set("ffBook", cur);
    if (b.custom) { drawAllTime(); return }
    const rows = b.rows.filter(r => !tf || r.o.includes(tf));
    const notes = [...new Set(rows.map(r => r.note).filter(Boolean))];
    $("recFoot").innerHTML = notes.map(n => `* ${esc(n)}`).join("<br>");
    $("recTable").innerHTML = `<thead><tr>${b.head.map((c, i) => `<th class="${i === 1 || /Runner|Opponent/.test(c) ? "l" : ""}${b.hideSm.includes(i) ? " hide-sm" : ""}">${c}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.map(r => `<tr>${r.h}</tr>`).join("") : `<tr><td colspan="${b.head.length}" style="text-align:left;color:var(--muted)">${esc(tf)} doesn't appear in this record book.</td></tr>`}</tbody>`;
  }
  $("cats").onclick = e => { const x = e.target.closest("button"); if (x) { cur = x.dataset.id; drawBook() } };
  $("catsel").onchange = () => { cur = $("catsel").value; drawBook() }; $("recTeam").onchange = drawBook;

  /* all-time standings: simple / expanded, sortable */
  const AT = D.allTime.map((r, i) => ({ ...r, i, pct: r.w / (r.w + r.l), diff: r.pf - r.pa, pfs: r.pf / r.szn, pas: r.pa / r.szn, poP: r.po / r.szn, cp: r.ch / r.szn }));
  const pctF = v => (v * 100).toFixed(1) + "%", n0 = v => String(v), n1 = v => v.toFixed(1);
  const ATC = [["szn", "Seasons", "", n0, 1, 1],
    ["w", "W", "Record", n0, 1, 0], ["l", "L", "Record", n0, 0, 0], ["wl", "W–L", "Record", null, 1, 2], ["pct", "Win %", "Record", pctF, 1, 1], ["fin", "Avg finish", "Record", n1, 0, 0],
    ["po", "Playoffs", "Postseason", n0, 1, 1], ["poP", "Playoff %", "Postseason", pctF, 1, 0], ["ca", "Title games", "Postseason", n0, 1, 0], ["ch", "Titles", "Postseason", n0, 1, 1], ["cp", "Title %", "Postseason", pctF, 1, 0],
    ["div", "Division titles", "Hardware", n0, 1, 0], ["hi", "High-score titles", "Hardware", n0, 1, 0], ["tr", "Tropnys", "Hardware", n0, 1, 0], ["tb", "Toilet Bowls", "Hardware", n0, 0, 0],
    ["pf", "Points for", "Scoring", f2, 1, 1], ["pa", "Points against", "Scoring", f2, 0, 0], ["diff", "Diff", "Scoring", f2, 1, 0], ["pfs", "PF / season", "Scoring", f2, 1, 0], ["pas", "PA / season", "Scoring", f2, 0, 0]];
  let atMode = store.get("ffAtMode") || "simple", atSort = null, atDir = 1, atUpd = () => {};
  function drawAllTime() {
    const cols = ATC.filter(c => atMode === "simple" ? c[5] : c[5] !== 2);
    const rows = [...AT];
    if (atSort) { const c = ATC.find(x => x[0] === atSort); rows.sort((a, b) => ((b[atSort] - a[atSort]) * (c[4] ? 1 : -1) * atDir) || a.i - b.i) }
    const best = {};
    cols.forEach(c => { if (c[0] === "wl" || c[0] === "szn") return; const v = AT.filter(r => r.szn >= 3).map(r => r[c[0]]); best[c[0]] = c[4] ? Math.max(...v) : Math.min(...v) });
    const groups = []; cols.forEach(c => { const g = groups[groups.length - 1]; if (g && g.n === c[2]) g.span++; else groups.push({ n: c[2], span: 1 }) });
    const th = c => { const on = atSort === c[0]; return `<th${on ? ` aria-sort="${(c[4] ? 1 : -1) * atDir > 0 ? "descending" : "ascending"}"` : ""}>${c[0] !== "wl" ? `<button class="sortb${on ? " on" : ""}" data-k="${c[0]}">${c[1]}<span aria-hidden="true">${on ? (atDir > 0 ? " ▼" : " ▲") : ""}</span></button>` : c[1]}</th>` };
    $("atBox").innerHTML = `
    <div class="at-bar">
      <div class="seg" role="group" aria-label="Table view"><button data-m="simple" aria-pressed="${atMode === "simple"}">Simple</button><button data-m="expanded" aria-pressed="${atMode === "expanded"}">Expanded · ${ATC.length - 1} stats</button></div>
      <div class="at-tools">${atSort ? `<button class="linkb" id="atReset">Reset to league order</button>` : `<span class="sub" style="margin:0;font-size:13px">Tap a column to sort</span>`}
        <span class="scrollbtns"><button class="sb" data-d="-1" aria-label="Scroll table left">◀</button><button class="sb" data-d="1" aria-label="Scroll table right">▶</button></span></div>
    </div>
    <div class="at-wrap"><div class="at-scroll" id="atScroll"><table class="at ${atMode}">
      ${atMode === "expanded" ? `<thead><tr class="grp"><th class="own" rowspan="2">Owner</th>${groups.map(g => `<th colspan="${g.span}" class="${g.n ? "g" : ""}">${g.n}</th>`).join("")}</tr><tr>` : `<thead><tr><th class="own">Owner</th>`}
      ${cols.map(th).join("")}</tr></thead>
      <tbody>${rows.map((r, k) => `<tr${r.szn < 3 ? ' class="dim"' : ""}><td class="own"><span class="tm"><span class="rk">${k + 1}</span>${crest(r.owner)}<b>${esc(r.owner)}</b></span></td>${cols.map(c => { if (c[0] === "wl") return `<td>${r.w}–${r.l}</td>`; const v = r[c[0]]; const isB = best[c[0]] !== undefined && r.szn >= 3 && Math.abs(v - best[c[0]]) < 1e-9 && v !== 0; return `<td class="${isB ? "best" : ""}${c[0] === "diff" ? (v > 0 ? " up" : " dn") : ""}">${c[0] === "diff" && v > 0 ? "+" : ""}${c[3](v)}</td>` }).join("")}</tr>`).join("")}</tbody>
    </table></div></div>
    <div class="legend"><span><span class="best-key">Gold</span> League best (owners with 3+ seasons)</span><span>Faded rows: fewer than 3 seasons</span><span>Final places use the league's rematch rule</span></div>`;
    const sc = $("atScroll"), wrap = sc.parentElement;
    const upd = () => { const over = sc.scrollWidth > sc.clientWidth + 2; wrap.classList.toggle("more-r", over && sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 2); wrap.classList.toggle("more-l", sc.scrollLeft > 2); $("atBox").querySelector(".scrollbtns").hidden = !over };
    sc.addEventListener("scroll", upd, { passive: true }); requestAnimationFrame(upd); atUpd = upd;
  }
  addEventListener("resize", () => atUpd());
  $("atBox").addEventListener("click", e => {
    const m = e.target.closest("[data-m]"); if (m) { atMode = m.dataset.m; store.set("ffAtMode", atMode); drawAllTime(); return }
    const s = e.target.closest(".sortb"); if (s) { const k = s.dataset.k; if (atSort === k) atDir = -atDir; else { atSort = k; atDir = 1 } const x = $("atScroll").scrollLeft; drawAllTime(); $("atScroll").scrollLeft = x; return }
    if (e.target.closest("#atReset")) { atSort = null; atDir = 1; drawAllTime(); return }
    const b = e.target.closest(".sb"); if (b) $("atScroll").scrollBy({ left: +b.dataset.d * Math.max(200, $("atScroll").clientWidth * .6), behavior: "smooth" });
  });
  drawBook();

  /* ---------- head-to-head ---------- */
  // games: [year, week, type R|P|C, ownerA, scoreA, ownerB, scoreB]
  const active = ownerNames.filter(o => O[o].active), former = ownerNames.filter(o => !O[o].active);
  const opts = `<optgroup label="Current owners">${active.map(o => `<option>${esc(o)}</option>`).join("")}</optgroup><optgroup label="Former owners">${former.map(o => `<option>${esc(o)}</option>`).join("")}</optgroup>`;
  $("a").innerHTML = opts; $("b").innerHTML = opts;
  $("a").value = active[0]; $("b").value = active[1];
  const meetings = (x, y, t) => D.games.filter(g => ((g[3] === x && g[5] === y) || (g[3] === y && g[5] === x)) && (t === "all" || t.includes(g[2])))
    .map(g => g[3] === x ? { y: g[0], wk: g[1], t: g[2], me: g[4], op: g[6], note: g[7] } : { y: g[0], wk: g[1], t: g[2], me: g[6], op: g[4], note: g[7] });
  const series = ms => ms.reduce((s, m) => { s[m.me > m.op ? "w" : m.me < m.op ? "l" : "t"]++; s.pf += m.me; s.pa += m.op; return s }, { w: 0, l: 0, t: 0, pf: 0, pa: 0 });
  const typeName = { R: "Regular season", P: "Playoffs", C: "Consolation" };
  function duelDraw() {
    const x = $("a").value, y = $("b").value, t = $("gtype").value;
    if (x === y) { $("duel").innerHTML = '<p class="sub">Pick two different owners.</p>'; return }
    const ms = meetings(x, y, t), s = series(ms), g = ms.length;
    if (!g) { $("duel").innerHTML = `<p class="empty">${esc(x)} and ${esc(y)} haven't played each other${t === "all" ? "" : " in these games"}.</p>`; return }
    const cx = O[x].color, cy = O[y].color;
    const recent = [...ms].sort((a, b) => b.y - a.y || b.wk - a.wk);
    $("duel").innerHTML = `<div class="duel"><div><div class="big" style="color:${cx}">${s.w}</div><div class="nm">${esc(x)}</div></div><div class="mid">${plural(g, "meeting")}${s.t ? ` · ${plural(s.t, "tie")}` : ""}</div><div><div class="big" style="color:${cy}">${s.l}</div><div class="nm">${esc(y)}</div></div></div>
      <div class="bar2" role="img" aria-label="${s.w} wins to ${s.l}"><span style="width:${s.w / g * 100}%;background:${cx}"></span><span style="flex:1;background:${cy}"></span></div>
      <div class="grid"><div class="panel"><h3>All meetings</h3><div class="tw" style="max-height:420px;overflow-y:auto"><table><thead><tr><th>Season</th><th class="l">Game</th><th>${esc(first(x))}</th><th>${esc(first(y))}</th><th>Result</th></tr></thead><tbody>${recent.map(m => `<tr><td>${m.y}</td><td class="l">${m.t === "R" ? "Week " + m.wk : typeName[m.t] + " · Wk " + m.wk}${m.note ? ` <span class="note-i" title="${esc(m.note)}">Special ruling</span>` : ""}</td><td>${f2(m.me)}</td><td>${f2(m.op)}</td><td class="${m.me > m.op ? "up" : m.me < m.op ? "dn" : "eq"}">${m.me > m.op ? "W" : m.me < m.op ? "L" : "T"}</td></tr>`).join("")}</tbody></table></div></div>
      <div class="panel"><h3>Series totals</h3><div class="pad"><dl style="display:grid;grid-template-columns:1fr auto;gap:8px;margin:0;font-variant-numeric:tabular-nums">
        <dt>${esc(first(x))} points</dt><dd style="margin:0">${f2(s.pf)}</dd><dt>${esc(first(y))} points</dt><dd style="margin:0">${f2(s.pa)}</dd>
        <dt>Avg margin (${esc(first(x))})</dt><dd style="margin:0">${((s.pf - s.pa) / g > 0 ? "+" : "") + ((s.pf - s.pa) / g).toFixed(2)}</dd>
        <dt>Postseason meetings</dt><dd style="margin:0">${ms.filter(m => m.t !== "R").length}</dd>
        <dt>Biggest win (${esc(first(x))})</dt><dd style="margin:0">${(() => { const m = ms.filter(m => m.me > m.op).sort((a, b) => (b.me - b.op) - (a.me - a.op))[0]; return m ? `+${f2(m.me - m.op)} (${m.y})` : "—" })()}</dd>
      </dl></div></div></div>`;
  }
  $("a").onchange = $("b").onchange = $("gtype").onchange = duelDraw; duelDraw();
  $("matrix").innerHTML = `<thead><tr><th></th>${active.map(o => `<th title="${esc(o)}">${esc(O[o].initials)}</th>`).join("")}</tr></thead><tbody>${active.map(x => `<tr><td>${who(x)}</td>${active.map(y => { if (x === y) return '<td class="self">—</td>'; const s = series(meetings(x, y, "all")); return `<td class="${s.w > s.l ? "w" : s.w < s.l ? "lo" : ""}">${s.w}–${s.l}${s.t ? "–" + s.t : ""}</td>` }).join("")}</tr>`).join("")}</tbody>`;

  /* ---------- rulebook ---------- */
  const dl = rows => `<dl>${rows.map(r => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join("")}</dl>`;
  $("rulesGrid").innerHTML = `
    <div class="panel"><h3>Format</h3><div class="pad">${dl(CT.format)}</div></div>
    <div class="panel"><h3>Playoff seeding</h3><div class="pad">${dl(CT.seeding)}</div></div>
    <div class="panel"><h3>Postseason rematches</h3><div class="pad"><p>${esc(CT.rematchRule)}</p></div></div>
    <div class="panel"><h3>Transactions</h3><div class="pad">${dl(CT.transactions)}</div></div>
    <div class="panel"><h3>Trophies</h3><div class="pad">${dl(CT.trophies)}</div></div>
    <div class="panel"><h3>Payouts · ${esc(CT.payouts.buyIn)} buy-in</h3><div class="pad">${dl(CT.payouts.rows)}<p class="fn" style="margin-top:10px">${esc(CT.payouts.note)}</p></div></div>
    <div class="panel wide"><h3>Choosing draft slots</h3><div class="pad">${CT.draftOrder.map(p => `<p>${esc(p)}</p>`).join("")}</div></div>`;
  const fmtDate = s => new Date(s + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  $("siteLog").innerHTML = (CT.siteUpdates || []).filter(u => !u.showFrom || Date.now() >= Date.parse(u.showFrom)).map(u => `<div class="season"><h4>${esc(u.version)}${u.name ? ` <span style="color:var(--gold-d)">“${esc(u.name)}”</span>` : ""}</h4><p class="vote">${fmtDate(u.date)}</p><ul>${u.items.map(c => `<li><span class="pill ${lab[c[0]][0]}">${lab[c[0]][1]}</span><span>${esc(c[1])}</span></li>`).join("")}</ul></div>`).join("");
  $("log").innerHTML = CT.changelog.map(s => `<div class="season"><h4>${esc(s.label)}</h4><ul>${s.items.map(c => `<li><span class="pill ${lab[c[0]][0]}">${lab[c[0]][1]}</span><span>${esc(c[1])}</span></li>`).join("")}</ul></div>`).join("");

  /* ---------- playoffs ---------- */
  // Appears once the regular season is complete in the data AND the reveal time in content.json has passed.
  const PL = D.playoffs;
  const poOpen = poLive;
  let poTab = "po", poWk = null, poG = null, poJump = null, champBanner = false;
  if (poOpen) {
    $("navPlayoffs").hidden = false;
    const rb = [...$("nav").querySelectorAll("a")].find(a => a.hash === "#records"); if (rb) rb.textContent = "Record Books";
    const PT = Object.fromEntries(PL.teams.map(t => [t.owner, t]));
    const [W1, W2, W3] = PL.weeks;
    const seedOf = s => (PL.teams.find(t => t.seed === s) || {}).owner;
    const ord = n => n + ((n % 100 > 10 && n % 100 < 14) ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
    // projected score in a game, including the home-team bonus (home per ESPN's schedule, or the better seed until it's posted)
    const isHome = (g, o) => {
      const home = (PL.home || {})[g.wk] || [];
      if (home.includes(g.A) || home.includes(g.B)) return home.includes(o);
      return PT[o].seed === Math.min(PT[g.A].seed, PT[g.B].seed);
    };
    const proj = (g, o) => { const p = (PL.proj[o] || {})[g.wk]; return p == null ? null : p + (isHome(g, o) ? PL.homeBonus || 0 : 0); };
    // bracket shapes match how ESPN ran this league's 2024 and 2025 postseasons
    const PO = [
      { id: "q1", wk: W1, lbl: "Quarterfinal · 3 vs 6", ref: "3 vs 6", a: { s: 3 }, b: { s: 6 } },
      { id: "q2", wk: W1, lbl: "Quarterfinal · 4 vs 5", ref: "4 vs 5", a: { s: 4 }, b: { s: 5 } },
      { id: "s1", wk: W2, lbl: "Semifinal", ref: "1-seed semifinal", a: { s: 1 }, b: { w: "q2" } },
      { id: "s2", wk: W2, lbl: "Semifinal", ref: "2-seed semifinal", a: { s: 2 }, b: { w: "q1" } },
      { id: "p5a", wk: W2, lbl: "5th place · Game 1 of 2", a: { l: "q1" }, b: { l: "q2" }, two: true },
      { id: "f", wk: W3, lbl: "Championship", a: { w: "s1" }, b: { w: "s2" }, final: true },
      { id: "p3", wk: W3, lbl: "3rd place", a: { l: "s1" }, b: { l: "s2" } },
      { id: "p5b", wk: W3, lbl: "5th place · Game 2 of 2", a: { l: "q1" }, b: { l: "q2" }, two: true }
    ];
    const CO = [
      { id: "a", wk: W1, lbl: "Round 1 · 7 vs 8", ref: "7 vs 8", a: { s: 7 }, b: { s: 8 } },
      { id: "b", wk: W1, lbl: "Round 1 · 9 vs 10", ref: "9 vs 10", a: { s: 9 }, b: { s: 10 } },
      { id: "c", wk: W1, lbl: "Round 1 · 11 vs 12", ref: "11 vs 12", a: { s: 11 }, b: { s: 12 } },
      { id: "d", wk: W2, lbl: "Upper game", a: { w: "a" }, b: { w: "b" } },
      { id: "e", wk: W2, lbl: "Middle game", a: { w: "c" }, b: { l: "a" } },
      { id: "g", wk: W2, lbl: "Lower game", a: { l: "b" }, b: { l: "c" } },
      { id: "t", wk: W3, lbl: "Tropny game · 7th place", a: { w: "d" }, b: { w: "e" }, final: true },
      { id: "n", wk: W3, lbl: "9th place", a: { l: "d" }, b: { w: "g" } },
      { id: "x", wk: W3, lbl: "11th place · Toilet Bowl", a: { l: "e" }, b: { l: "g" } }
    ];
    // a finished postseason game between two owners, from the game log: { a score, b score }
    const result = (x, y, w) => {
      const g = D.games.find(g => g[0] === PL.year && g[1] === w && g[2] !== "R" && ((g[3] === x && g[5] === y) || (g[3] === y && g[5] === x)));
      return g && (g[3] === x ? [g[4], g[6]] : [g[6], g[4]]);
    };
    const resolve = games => {
      const out = {};
      const who = r => r.s ? seedOf(r.s) : r.w ? out[r.w].win : out[r.l].lose;
      const tbd = r => `${r.w ? "Winner" : "Loser"} of ${out[r.w || r.l].ref}`;
      for (const g of games) {
        const A = who(g.a), B = who(g.b), o = out[g.id] = { ...g, A, B, ref: g.ref || g.lbl, ta: A ? null : tbd(g.a), tb: B ? null : tbd(g.b) };
        if (!A || !B) continue;
        // rematch rule: a pair that already met this postseason is decided on combined score
        const before = Object.values(out).filter(z => z !== o && z.played && z.wk < g.wk && ((z.A === A && z.B === B) || (z.A === B && z.B === A)));
        if (before.length) o.carry = [0, 1].map(i => before.reduce((s, z) => s + ((z.A === A) === (i === 0) ? z.sa : z.sb), 0));
        const r = result(A, B, g.wk);
        if (!r) continue;
        o.played = true; [o.sa, o.sb] = r;
        if (o.carry) o.combined = [o.sa + o.carry[0], o.sb + o.carry[1]];
        const [ta, tb] = o.combined || [o.sa, o.sb];
        o.win = ta >= tb ? A : B; o.lose = o.win === A ? B : A;
      }
      return out;
    };
    const series = (x, y) => {
      const gs = D.games.filter(g => (g[3] === x && g[5] === y) || (g[3] === y && g[5] === x))
        .map(g => g[3] === x ? { y: g[0], wk: g[1], t: g[2], a: g[4], b: g[6] } : { y: g[0], wk: g[1], t: g[2], a: g[6], b: g[4] })
        .sort((p, q) => p.y - q.y || p.wk - q.wk);
      const post = gs.filter(g => g.t !== "R"), last = gs[gs.length - 1];
      const pair = r => [r.owner, r.ru].sort().join("|") === [x, y].sort().join("|");
      let lastTxt = "";
      if (last) {
        const lastOfYear = !gs.some(z => z.y === last.y && z.t === last.t && z.wk > last.wk);
        const name = last.t === "P" && lastOfYear && R.champions.some(r => r.y === last.y && pair(r)) ? `${last.y} Championship`
          : last.t === "C" && lastOfYear && R.tropny.some(r => r.y === last.y && pair(r)) ? `${last.y} Tropny final`
          : last.t === "R" ? `Week ${last.wk}, ${last.y}` : `${last.y} ${last.t === "P" ? "Playoffs" : "Consolation"}`;
        lastTxt = `${name}, ${last.a > last.b ? `${first(x)} ${f2(last.a)}–${f2(last.b)}` : `${first(y)} ${f2(last.b)}–${f2(last.a)}`}`;
      }
      return { n: gs.length, w: gs.filter(g => g.a > g.b).length, l: gs.filter(g => g.b > g.a).length, pa: gs.reduce((t, g) => t + g.a, 0), pb: gs.reduce((t, g) => t + g.b, 0),
        post: post.length ? `${post.filter(g => g.a > g.b).length}–${post.filter(g => g.b > g.a).length}` : "None", last: lastTxt };
    };
    const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
    const winChance = (a, b) => 0.5 * (1 + erf((a - b) / (25 * Math.SQRT2) / Math.SQRT2));
    const curWeek = G => PL.weeks.find(w => Object.values(G).some(g => g.wk === w && !g.played)) || W3;

    const brow = (o, ref, g, i) => {
      if (!o) return `<div class="row tbd"><span class="sd"></span><span></span><span class="nm">${esc(ref)}</span><span></span></div>`;
      let pts = "";
      if (g.played) pts = `<span class="pts">${f1(g.combined ? g.combined[i] : i ? g.sb : g.sa)}</span>`;
      else if (g.A && g.B && proj(g, o) != null) pts = `<span class="pts p"><span class="pl">proj </span>${f1(proj(g, o))}</span>`;
      return `<div class="row${g.played ? (g.win === o ? " w" : " l") : ""}"><span class="sd">${PT[o].seed}</span>${crest(o)}<span class="nm">${esc(o)}</span>${pts}</div>`;
    };
    const bcard = (g, now) => `<button class="g${g.final ? " final" : ""}${!g.played && g.wk === now ? " now" : ""}" data-id="${g.id}" data-wk="${g.wk}">
      <div class="gl"><span>${esc(g.lbl)}</span><em>${g.played ? (g.combined ? "Final · 2 games" : "Final") : `Week ${g.wk}`}</em></div>${brow(g.A, g.ta, g, 0)}${brow(g.B, g.tb, g, 1)}</button>`;
    const bye = s => `<div class="g bye"><div class="gl"><span>First-round bye</span><em>Week ${W1}</em></div>${brow(seedOf(s), "", {}, 0)}</div>`;

    // one bracket panel (playoff tree or consolation ladder), rendered into any element with class "bkp"
    function bracket(root, mode, G, now) {
      const po = mode === "po";
      const at = (r, c, html, span) => `<div class="cell" style="grid-row:${r}${span ? " / span " + span : ""};grid-column:${c}">${html}</div>`;
      const desk = po ? `<div class="tree">
          <div class="rh" style="grid-column:1">Quarterfinals · Week ${W1}</div><div class="rh" style="grid-column:3">Semifinals · Week ${W2}</div><div class="rh" style="grid-column:5">Championship · Week ${W3}</div>
          ${at(2, 1, bye(1))}${at(3, 1, bcard(G.q2, now))}${at(4, 1, bcard(G.q1, now))}${at(5, 1, bye(2))}
          <div class="conn" style="grid-row:2 / span 2;grid-column:2"><i></i></div><div class="conn" style="grid-row:4 / span 2;grid-column:2"><i></i></div>
          ${at(2, 3, bcard(G.s1, now), 2)}${at(4, 3, bcard(G.s2, now), 2)}
          <div class="conn" style="grid-row:2 / span 4;grid-column:4"><i></i></div>${at(2, 5, bcard(G.f, now), 4)}</div>
        <div class="place"><div><h4>3rd place · Week ${W3}</h4>${bcard(G.p3, now)}</div><div><h4>5th place · Weeks ${W2}–${W3}, combined score</h4><div style="display:grid;gap:10px">${bcard(G.p5a, now)}${bcard(G.p5b, now)}</div></div></div>`
        : `<div class="lad">${PL.weeks.map(w => `<div class="col"><h4>Week ${w}</h4>${CO.filter(g => g.wk === w).map(g => bcard(G[g.id], now)).join("")}</div>`).join("")}</div>`;
      const rounds = po
        ? [{ n: "Quarterfinals", w: W1, html: `${bye(1)}${bcard(G.q2, now)}${bcard(G.q1, now)}${bye(2)}` },
           { n: "Semifinals", w: W2, html: `${bcard(G.s1, now)}${bcard(G.s2, now)}<h4>Placement</h4>${bcard(G.p5a, now)}` },
           { n: "Championship", w: W3, html: `${bcard(G.f, now)}<h4>Placement</h4>${bcard(G.p3, now)}${bcard(G.p5b, now)}` }]
        : PL.weeks.map((w, i) => ({ n: ["Round 1", "Round 2", "Final round"][i], w, html: CO.filter(g => g.wk === w).map(g => bcard(G[g.id], now)).join("") }));
      root.dataset.mode = mode;
      root.innerHTML = `<div class="phd"><h3>${po ? "Playoff bracket" : "Consolation ladder"}</h3>
          <span>${po ? "Seeds 1 and 2 have a bye · 5th place is decided over two weeks" : "The Tropny goes to 7th place · the 11th-place loser takes the Toilet Bowl"}</span></div>
        <div class="desk">${desk}</div>
        <div class="mob"><div class="mnav"><button class="prev" aria-label="Previous round">◀</button><div class="lbl"></div><button class="next" aria-label="Next round">▶</button></div>
          <div class="car">${rounds.map(r => `<div class="rd">${r.html}</div>`).join("")}</div><div class="dots">${rounds.map(() => "<i></i>").join("")}</div></div>`;
      const q = s => root.querySelector(s), car = q(".car");
      const label = i => {
        q(".lbl").innerHTML = `<b>${rounds[i].n}</b><small>Week ${rounds[i].w} · Round ${i + 1} of ${rounds.length}</small>`;
        q(".prev").disabled = i === 0; q(".next").disabled = i === rounds.length - 1;
        [...q(".dots").children].forEach((d, j) => d.classList.toggle("on", j === i));
      };
      const idx = () => Math.round(car.scrollLeft / (car.clientWidth || 1));
      car.onscroll = () => label(idx());
      q(".prev").onclick = () => car.scrollTo({ left: (idx() - 1) * car.clientWidth, behavior: "smooth" });
      q(".next").onclick = () => car.scrollTo({ left: (idx() + 1) * car.clientWidth, behavior: "smooth" });
      const start = Math.max(0, PL.weeks.indexOf(now));
      requestAnimationFrame(() => { car.scrollLeft = start * car.clientWidth; label(start); });
    }
    const side = (o, r) => { const t = PT[o]; return `<div class="side${r ? " r" : ""}">${crest(o)}<div><div class="n">${esc(o)}</div><div class="t">${esc(t.team)}</div><div class="rc">${t.w}–${t.l} · ${ord(t.seed)} seed</div></div></div>`; };
    function mcard(g) {
      if (!g.A || !g.B) return `<div class="mc" id="pm-${g.id}" style="border-top-color:#cfc8b8"><div class="mc-top">${esc(g.lbl)}<span>Week ${g.wk}</span></div>
        <p class="tbdcard">${esc(g.A || g.ta)} vs ${esc(g.B || g.tb)}. This matchup is set once Week ${g.wk - 1} is final.</p></div>`;
      const s = series(g.A, g.B), ca = O[g.A].color, cb = O[g.B].color;
      let mid, bar = "";
      if (g.played) {
        const [va, vb] = g.combined || [g.sa, g.sb];
        mid = `<div class="lb">${g.combined ? "Final · combined score" : "Final"}</div><div class="sc"><b class="${va < vb ? "lo" : ""}">${f1(va)}</b><span>VS</span><b class="${vb < va ? "lo" : ""}">${f1(vb)}</b></div>`;
      } else {
        const pa = proj(g, g.A), pb = proj(g, g.B);
        if (pa == null || pb == null) mid = `<div class="lb">Week ${g.wk}</div><div class="sc">VS</div>`;
        else {
          // in a rematch, the lead from the first meeting counts: this is the chance of winning on combined score
          const [ca0, cb0] = g.carry || [0, 0], lead = ca0 - cb0, what = g.carry ? "Projected series win chance" : "Projected win chance";
          const p = winChance(pa + ca0, pb + cb0), pc = Math.round(p * 100);
          mid = `<div class="lb">Projected score</div><div class="sc">${f1(pa)}<span>VS</span>${f1(pb)}</div>${g.carry && lead ? `<div class="lb">${esc(first(lead > 0 ? g.A : g.B))} leads by ${f2(Math.abs(lead))}</div>` : ""}`;
          bar = `<div class="edge" role="img" aria-label="${what} ${esc(first(g.A))} ${pc}%"><i style="width:${p * 100}%;background:${ca}"></i><i style="flex:1;background:${cb}"></i></div>
            <div class="el"><span>${esc(first(g.A))} ${pc}%</span><span>${what}</span><span>${100 - pc}% ${esc(first(g.B))}</span></div>`;
        }
      }
      const ser = s.n ? `<div class="tally" role="img" aria-label="Series ${s.w} to ${s.l}"><b style="color:${ca}">${s.w}</b><div class="tb"><i style="width:${s.w / (s.w + s.l || 1) * 100}%;background:${ca}"></i><i style="flex:1;background:${cb}"></i></div><b style="color:${cb}">${s.l}</b></div>
        <div class="facts"><span><em>Points</em>${f2(s.pa)}–${f2(s.pb)}</span><span><em>Postseason</em>${s.post}</span><span><em>Last</em>${esc(s.last)}</span></div>`
        : `<div class="facts" style="justify-content:flex-start"><span>First ever meeting</span></div><div></div>`;
      return `<article class="mc" id="pm-${g.id}"><div class="mc-top">${esc(g.lbl)}<span>Week ${g.wk}${g.two ? " · combined over 2 weeks" : ""}</span></div>
        <div class="vs">${side(g.A)}<div class="mid">${mid}</div>${side(g.B, true)}</div>${bar}<div class="ser"><div class="lb">All-time series</div>${ser}</div></article>`;
    }
    function poCards() {
      const games = (poTab === "po" ? PO : CO).filter(g => g.wk === poWk).map(g => poG[g.id]);
      $("poMuTitle").textContent = `Week ${poWk} matchups`;
      $("poWkSeg").innerHTML = PL.weeks.map(w => `<button data-w="${w}" aria-pressed="${w === poWk}">Week ${w}</button>`).join("");
      $("poByes").textContent = poTab === "po" && poWk === W1 ? `On bye: ${seedOf(1)} (1st seed) and ${seedOf(2)} (2nd seed).` : "";
      $("poCards").innerHTML = games.map(g => mcard(g)).join("");
    }
    // postseason résumés for this year's playoff teams; "Title games" and "Playoff trips" drop off on phones
    function resumes(table) {
      const P = PL.resumes.filter(p => PT[p.owner] && PT[p.owner].seed <= PL.fieldSize).sort((a, b) => PT[a.owner].seed - PT[b.owner].seed);
      const pct = p => p.w + p.l ? p.w / (p.w + p.l) : 0;
      const best = { ch: Math.max(...P.map(p => p.ch)), ca: Math.max(...P.map(p => p.ca)), po: Math.max(...P.map(p => p.po)), pct: Math.max(...P.map(pct)) };
      const hl = (v, b) => v === b && b > 0 ? "best" : "";
      table.innerHTML = `<thead><tr><th>Owner</th><th>Titles</th><th class="hide-sm">Title games</th><th class="hide-sm">Playoff trips</th><th>Playoff record</th></tr></thead><tbody>${P.map(p => `<tr>
        <td><span class="own">${crest(p.owner)}<span>${esc(p.owner)}<small><b>${ord(PT[p.owner].seed)} seed</b> this year</small></span></span></td>
        <td class="${hl(p.ch, best.ch)}">${p.ch}${p.titles.length ? `<span class="yrs">${p.titles.join(", ")}</span>` : ""}</td>
        <td class="hide-sm ${hl(p.ca, best.ca)}">${p.ca}</td><td class="hide-sm ${hl(p.po, best.po)}">${p.po} of ${p.szn}</td>
        <td class="${hl(pct(p), best.pct)}">${p.w}–${p.l}<span class="yrs">${p.w + p.l ? Math.round(pct(p) * 100) + "%" : "—"}</span></td></tr>`).join("")}</tbody>`;
    }
    var poRender = () => {
      poG = resolve(poTab === "po" ? PO : CO);
      const now = curWeek(poG);
      if (poWk == null) poWk = now;
      $("poEyebrow").textContent = `${PL.year} postseason · Weeks ${W1}–${W3}`;
      $("poIntro").textContent = poTab === "po"
        ? "Six teams, three weeks, one champion. Seeds 1–3 go to the division winners, 4–5 to the best remaining records and 6 to the top scorer among the rest."
        : "The six teams outside the playoffs play a three-week ladder for the Tropny, and to stay out of last place.";
      $("po-t-po").setAttribute("aria-selected", poTab === "po"); $("po-t-co").setAttribute("aria-selected", poTab === "co");
      $("poResumes").hidden = poTab !== "po";
      bracket($("poBk"), poTab, poG, now); poCards();
    };
    var jumpToCard = (id, smooth = true) => {
      const m = $("pm-" + id); if (!m) return;
      m.scrollIntoView({ behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto", block: "start" });
      m.classList.add("flash"); setTimeout(() => m.classList.remove("flash"), 1200);
    };
    $("po-t-po").onclick = () => { poTab = "po"; poWk = null; history.replaceState(null, "", "#playoffs"); poRender(); };
    $("po-t-co").onclick = () => { poTab = "co"; poWk = null; history.replaceState(null, "", "#consolation"); poRender(); };
    $("poWkSeg").onclick = e => { const b = e.target.closest("button"); if (b) { poWk = +b.dataset.w; poCards(); } };
    // a game in a bracket: on the Playoffs page, jump to its matchup card; on Home, open the Playoffs page at that card
    document.addEventListener("click", e => {
      const b = e.target.closest(".bkp button.g"); if (!b) return;
      const mode = b.closest(".bkp").dataset.mode;
      if (location.hash === (mode === "po" ? "#playoffs" : "#consolation")) { poWk = +b.dataset.wk; poCards(); jumpToCard(b.dataset.id); return; }
      poTab = mode; poWk = +b.dataset.wk; poJump = b.dataset.id;  // routing jumps to the card once the page is shown
      location.hash = mode === "po" ? "#playoffs" : "#consolation";
    });
    addEventListener("resize", () => document.querySelectorAll(".bkp .car").forEach(car => { if (car.clientWidth) car.scrollLeft = Math.round(car.scrollLeft / car.clientWidth) * car.clientWidth; }));
    resumes($("poPs"));

    /* Home page, playoffs mode: brackets and résumés in the wide column, scoring champion and rule changes on the right */
    $("homeReg").hidden = true; $("homePo").hidden = false; $("homePR").closest(".panel").hidden = true; $("hpScorePanel").hidden = false;
    $("homeRule").closest(".panel").hidden = true; $("hpRemPanel").hidden = false;
    $("hpRem").innerHTML = (CT.playoffReminders || []).map(r => `<li>${esc(r)}</li>`).join("");
    const hG = resolve(PO), hC = resolve(CO);
    bracket($("hpBkPo"), "po", hG, curWeek(hG));
    bracket($("hpBkCo"), "co", hC, curWeek(hC));
    resumes($("hpRes"));
    // championship banner, in the Matchup of the Week spot, once both finalists are known
    const F = hG.f;
    if (F.played) {  // the title game is final: congratulate the champion in the main banner
      document.querySelector("#hero h1").textContent = `Congrats to our champion, ${F.win}`;
      document.querySelector("#hero h1 + p").textContent = `Thanks for a great season! Already looking forward to ${PL.year + 1}`;
    }
    if (F.A && F.B) {
      champBanner = true;
      const sr = series(F.A, F.B), ca = O[F.A].color, cb = O[F.B].color, fa = first(F.A), fb = first(F.B);
      const sa = F.played ? F.sa : proj(F, F.A), sb = F.played ? F.sb : proj(F, F.B), known = sa != null && sb != null;
      const pc = known && !F.played ? Math.round(winChance(sa, sb) * 100) : null, margin = sr.n ? (sr.pa - sr.pb) / sr.n : 0;
      const bs = (o, r) => `<div class="side${r ? " r" : ""}">${crest(o)}<div class="who"><div class="nm">${esc(o)}</div><div class="tmn">${esc(PT[o].team)}</div>
        <div class="rec">${rec(PT[o])} · Seed ${PT[o].seed} · ${esc(PT[o].div)}</div></div></div>`;
      $("motw").innerHTML = `<div class="in">
        <div class="top"><div class="eyebrow" id="motw-lbl">Championship · Week ${W3}</div>
          <div class="why">${F.played ? `<b>${esc(F.win)}</b> wins the ${PL.year} title` : `For the <b>${PL.year}</b> title`}</div></div>
        <div class="vs">${bs(F.A)}<div class="proj"><div class="lbl">${F.played ? "Final" : "Projected score"}</div><div class="sc">${known ? `${f1(sa)}<span>VS</span>${f1(sb)}` : "—"}</div></div>${bs(F.B, true)}</div>
        ${pc != null ? `<div class="edge" role="img" aria-label="Projected win chance: ${esc(fa)} ${pc}%, ${esc(fb)} ${100 - pc}%"><i style="width:${pc}%;background:${ca}"></i><i style="flex:1;background:${cb}"></i></div>
        <div class="edge-lbl"><span>${esc(fa)} ${pc}%</span><span>Projected win chance</span><span>${100 - pc}% ${esc(fb)}</span></div>` : ""}
        <div class="series"><div class="lbl">All-time series</div>${sr.n ? `<div class="tally" role="img" aria-label="${esc(fa)} ${sr.w}, ${esc(fb)} ${sr.l}"><span class="n" style="color:${ca}">${sr.w}</span><div class="tbar"><i style="width:${sr.w / (sr.w + sr.l || 1) * 100}%;background:${ca}"></i><i style="flex:1;background:${cb}"></i></div><span class="n" style="color:${cb}">${sr.l}</span></div>
          <div class="facts"><span><em>Points</em>${f2(sr.pa)}–${f2(sr.pb)}</span><span><em>Avg margin</em>${esc(margin >= 0 ? fa : fb)} +${f2(Math.abs(margin))}</span><span><em>Postseason</em>${sr.post}</span><span><em>Last</em>${esc(sr.last)}</span></div>`
          : `<div class="facts" style="justify-content:flex-start"><span>First ever meeting</span></div><div></div>`}</div></div>`;
    }
    // regular season scoring champion, ranked against every season since 2019
    const top = [...PL.teams].sort((a, b) => b.pf - a.pf)[0];
    const seasonsPF = [{ owner: top.owner, y: PL.year, pf: top.pf, me: true }, ...PL.teams.filter(t => t !== top).map(t => ({ owner: t.owner, y: PL.year, pf: t.pf })),
      ...Object.entries(D.seasons).flatMap(([y, s]) => s.teams.map(t => ({ owner: t.owner, y: +y, pf: t.pf })))].sort((a, b) => b.pf - a.pf);
    const rank = seasonsPF.findIndex(x => x.me) + 1, prev = seasonsPF.find(x => !x.me);
    const games = top.w + top.l + (top.t || 0);
    $("hpScore").innerHTML = `<div class="hp-champ">
      <div class="hp-row">${who(top.owner, top.team)}<div class="big">${f2(top.pf)}<small>${top.w}–${top.l} · ${f1(top.pf / games)}/game</small></div></div>
      <div><span class="rank">${rank === 1 ? "New league record" : `#${rank} all-time`}</span></div>
      <p>${rank === 1 ? `Passes ${esc(prev.owner)}'s ${f2(prev.pf)} from ${prev.y}.`
        : `${ord(rank)} best since 2019. Record: ${esc(seasonsPF[0].owner)}, ${f2(seasonsPF[0].pf)} (${seasonsPF[0].y}).`}
        <a href="#records" id="hpScoreLink">Record Books</a></p></div>`;
    $("hpScoreLink").onclick = () => { cur = "hiSeason"; drawBook(); };
  }

  /* ---------- routing ---------- */
  const views = [...document.querySelectorAll(".view")], links = [...$("nav").querySelectorAll("a")];
  function go() {
    let id = (location.hash || "#home").slice(1);
    if (id === "consolation") { id = "playoffs"; poTab = "co"; }
    if (id === "playoffs" && !poOpen) id = "home";
    const v = views.some(x => x.dataset.view === id) ? id : "home";
    if (v === "playoffs") poRender();
    views.forEach(x => x.hidden = x.dataset.view !== v); links.forEach(l => l.toggleAttribute("aria-current", l.hash === "#" + v));
    $("hero").hidden = v !== "home"; $("motw").hidden = v !== "home" || !(M || champBanner); $("nav").classList.remove("open"); $("menuBtn").setAttribute("aria-expanded", "false"); window.scrollTo(0, 0);
    if (v === "playoffs" && poJump) { const j = poJump; poJump = null; setTimeout(() => jumpToCard(j, false), 0); }
  }
  addEventListener("hashchange", go); go();
  $("menuBtn").onclick = () => { const o = $("nav").classList.toggle("open"); $("menuBtn").setAttribute("aria-expanded", o) };
})();
