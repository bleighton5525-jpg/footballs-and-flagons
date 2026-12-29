"""Turn the raw ESPN season files + hand-kept overrides/content into site/data/league.json.

Usage:  python3 scripts/build_data.py
Reads:  data/raw/<year>.json (from fetch_espn.py), data/overrides.json, data/content.json
League rules applied here are documented in data/league_notes.md.
"""
import json
import math
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "site" / "data" / "league.json"

OV = json.loads((ROOT / "data" / "overrides.json").read_text())
CONTENT = json.loads((ROOT / "data" / "content.json").read_text())
FIRST = OV["first_season"]

# muted, distinguishable owner colors (all readable with white initials)
PALETTE = ["#7a1f1f", "#2f5d50", "#6b4e16", "#4a3b73", "#2d4a6e", "#8a5a00", "#6e2d5c", "#3d6b2f",
           "#8c3b1f", "#1f5f7a", "#5a5a62", "#56701f", "#7a3b3b", "#35606e", "#6d5a2e", "#4f4a7a"]


def clean(s):
    return re.sub(r"\s+", " ", s or "").strip()


def playoff_format(year):
    f = OV["playoff_format"]
    return f.get(str(year)) or f[max(k for k in f if k.endswith("+") and int(k[:-1]) <= year)]


def load_season(year):
    d = json.loads((RAW / f"{year}.json").read_text())
    members = {m["id"]: clean(f'{m.get("firstName", "")} {m.get("lastName", "")}') for m in d["members"]}
    div_names = {x["id"]: x["name"] for x in d["settings"]["scheduleSettings"]["divisions"]}
    rename = OV.get("division_names", {}).get(str(year), {})
    teams = {}
    for t in d["teams"]:
        name = members.get(t["primaryOwner"], "Unknown owner")
        owner = OV["owner_aliases"].get(name, name)
        teams[t["id"]] = {
            "id": t["id"], "owner": owner, "team": clean(t.get("name") or f'{t.get("location", "")} {t.get("nickname", "")}'),
            "div": rename.get(div_names.get(t["divisionId"], ""), div_names.get(t["divisionId"], "")),
            "espnRank": t.get("rankCalculatedFinal") or 0,
        }
    reg_weeks = d["settings"]["scheduleSettings"]["matchupPeriodCount"]
    games = []
    for m in d["schedule"]:
        h, a = m["home"], m.get("away")
        tier = m["playoffTierType"]
        done = m["winner"] != "UNDECIDED" or (a is None and tier != "NONE" and m["matchupPeriodId"] < d["status"]["currentMatchupPeriod"])
        g = {"y": year, "wk": m["matchupPeriodId"], "tier": tier, "done": done,
             "a": teams[h["teamId"]]["owner"], "at": h["teamId"], "as": round(h["totalPoints"], 2),
             "b": teams[a["teamId"]]["owner"] if a else None, "bt": a["teamId"] if a else None,
             "bs": round(a["totalPoints"], 2) if a else None, "winner": None}
        if a and m["winner"] in ("HOME", "AWAY"):
            g["winner"] = g["a"] if m["winner"] == "HOME" else g["b"]
        # league rulings that changed a final score (see data/overrides.json)
        for adj in OV.get("score_adjustments", []):
            if adj["season"] == year and adj["week"] == g["wk"] and adj["owner"] in (g["a"], g["b"]):
                side = "as" if g["a"] == adj["owner"] else "bs"
                g[side] = round(g[side] + adj["add"], 2)
                g["note"] = adj["reason"]
                if a:
                    g["winner"] = g["a"] if g["as"] > g["bs"] else g["b"]
        games.append(g)
    status = d["status"]
    return {"year": year, "teams": teams, "games": games, "regWeeks": reg_weeks,
            "homeBonus": d["settings"]["scoringSettings"].get("playoffHomeTeamBonus") or 0,
            "currentWeek": status.get("currentMatchupPeriod"),
            "complete": not status.get("isActive", False) or status.get("currentMatchupPeriod", 0) > reg_weeks + 3}


def reg_records(season, through_week=None):
    """Regular season W/L/T, PF, PA and streak per team id, from completed games."""
    rec = {tid: {"w": 0, "l": 0, "t": 0, "pf": 0.0, "pa": 0.0, "results": []} for tid in season["teams"]}
    for g in sorted(season["games"], key=lambda g: g["wk"]):
        if g["tier"] != "NONE" or not g["done"] or g["bt"] is None:
            continue
        if through_week is not None and g["wk"] > through_week:
            continue
        for me, my, opp in ((g["at"], g["as"], g["bs"]), (g["bt"], g["bs"], g["as"])):
            r = rec[me]
            r["pf"] += my; r["pa"] += opp
            res = "W" if my > opp else "L" if my < opp else "T"
            r[{"W": "w", "L": "l", "T": "t"}[res]] += 1
            r["results"].append(res)
    for r in rec.values():
        r["pf"], r["pa"] = round(r["pf"], 2), round(r["pa"], 2)
        res = r.pop("results")
        n = 0
        while n < len(res) and res[-1 - n] == res[-1]:
            n += 1
        r["streak"] = f"{res[-1]}{n}" if res else ""
    return rec


def by_record(rec):
    return lambda tid: (-rec[tid]["w"], rec[tid]["l"], -rec[tid]["pf"])


def final_places(season):
    """ESPN final ranks, corrected by the rematch rule and hand overrides."""
    teams = season["teams"]
    rank = {tid: t["espnRank"] for tid, t in teams.items()}
    post = [g for g in season["games"] if g["tier"] != "NONE" and g["bt"] is not None]
    notes = {}
    if post:
        last = max(g["wk"] for g in post)
        for g in (g for g in post if g["wk"] == last):
            a, b = g["at"], g["bt"]
            meets = [x for x in post if {x["at"], x["bt"]} == {a, b}]
            if len(meets) > 1:
                tot = lambda t: round(sum(x["as"] if x["at"] == t else x["bs"] for x in meets), 2)
                hi, lo = sorted((rank[a], rank[b]))
                w, l = (a, b) if tot(a) > tot(b) else (b, a)
                rank[w], rank[l] = hi, lo
                notes[hi] = {"combined": True, "ws": tot(w), "ls": tot(l)}
    by_owner = {t["owner"]: tid for tid, t in teams.items()}
    for o in OV["placement_overrides"]:
        if o["season"] == season["year"]:
            w, l = by_owner[o["winner"]], by_owner[o["loser"]]
            rank[w], rank[l] = o["place"], o["place"] + 1
            notes[o["place"]] = {"override": o["reason"]}
    return rank, notes


def place_game(season, rank, notes, place):
    """Winner, loser and score of the final-week game that decided `place`."""
    inv = {r: tid for tid, r in rank.items()}
    w, l = inv.get(place), inv.get(place + 1)
    if w is None or l is None:
        return None
    n = notes.get(place, {})
    if "ws" in n:
        return {"ws": n["ws"], "ls": n["ls"], "note": "Combined score of two meetings"}
    post = [g for g in season["games"] if g["tier"] != "NONE" and g["bt"] is not None and {g["at"], g["bt"]} == {w, l}]
    if not post:
        return None
    g = max(post, key=lambda g: g["wk"])
    ws, ls = (g["as"], g["bs"]) if g["at"] == w else (g["bs"], g["as"])
    out = {"ws": ws, "ls": ls}
    if g.get("note"):
        out["note"], out["adjusted"] = g["note"], True
    return out


def seed_teams(season, rec, rule):
    """Playoff seeds for the current season under the league's rules."""
    teams = season["teams"]
    order = sorted(teams, key=by_record(rec))
    if rule == "record":
        return {tid: i + 1 for i, tid in enumerate(order[:6])}
    divs = defaultdict(list)
    for tid in order:
        divs[teams[tid]["div"]].append(tid)
    winners = sorted((v[0] for v in divs.values()), key=by_record(rec))
    rest = [tid for tid in order if tid not in winners]
    top5 = winners + rest[:2]
    outside = sorted((tid for tid in order if tid not in top5), key=lambda t: -rec[t]["pf"])
    seeds = {tid: i + 1 for i, tid in enumerate(top5)}
    if outside:
        seeds[outside[0]] = 6
    return seeds


# Power ranking formula, agreed by the league in October 2026. Projection and recent form are
# scaled 0–1 between the league's worst and best team; all-play and win % are already 0–1.
POWER_WEIGHTS = {"allPlay": 0.35, "projection": 0.30, "last3": 0.10, "winPct": 0.25}


def weekly_scores(season, through):
    scores = defaultdict(dict)
    for g in season["games"]:
        if g["tier"] == "NONE" and g["done"] and g["bt"] is not None and g["wk"] <= through:
            scores[g["wk"]][g["at"]] = g["as"]
            scores[g["wk"]][g["bt"]] = g["bs"]
    return scores


def best_lineup_points(players, week, slot_counts):
    """Projected points for the best possible starting lineup in a week (bench and IR excluded)."""
    flex = {3, 5, 7, 23}  # RB/WR, WR/TE, OP, FLEX: fill these after the fixed positions
    used, total = set(), 0.0
    for slot in sorted(slot_counts, key=lambda s: (s in flex, s)):
        for _ in range(slot_counts[slot]):
            options = [pid for pid, p in players.items() if pid not in used and slot in p["elig"]]
            if options:
                pick = max(options, key=lambda pid: players[pid]["proj"].get(str(week), 0))
                used.add(pick)
                total += players[pick]["proj"].get(str(week), 0)
    return total


def rest_of_season(proj, after_week, reg_weeks):
    """Average projected points per week over the rest of the regular season, per team id."""
    if not proj:
        return {}
    slot_counts = {int(k): v for k, v in proj["lineupSlotCounts"].items() if int(k) not in (20, 21)}
    weeks = range(after_week + 1, reg_weeks + 1)
    if not weeks:
        return {}
    out = {}
    for tid, players in proj["teams"].items():
        active = {pid: p for pid, p in players.items() if p["slot"] != 21}  # skip IR
        out[int(tid)] = sum(best_lineup_points(active, w, slot_counts) for w in weeks) / len(weeks)
    return out


def matchup_of_the_week(season, power, proj, week):
    """The upcoming game whose two teams have the best combined all-play record, with projections."""
    ap = {p["tid"]: p for p in power}
    games = [g for g in season["games"] if g["wk"] == week and g["tier"] == "NONE" and g["bt"] is not None]
    if not games:
        return None
    g = max(games, key=lambda g: (ap[g["at"]]["apW"] + ap[g["bt"]]["apW"], ap[g["at"]]["score"] + ap[g["bt"]]["score"]))
    out = {"wk": week, "a": g["a"], "b": g["b"]}
    if proj and all(str(t) in proj["teams"] for t in (g["at"], g["bt"])):
        set_lineups = proj["currentWeek"] == week  # lineups in the file were set for this week
        slot_counts = {int(k): v for k, v in proj["lineupSlotCounts"].items() if int(k) not in (20, 21)}

        def projected(tid):
            players = proj["teams"][str(tid)]
            if set_lineups:
                return sum(p["proj"].get(str(week), 0) for p in players.values() if p["slot"] not in (20, 21))
            return best_lineup_points({k: p for k, p in players.items() if p["slot"] != 21}, week, slot_counts)

        pa, pb = projected(g["at"]), projected(g["bt"])
        # win chance: each team's score varies ~25 points around its projection
        win_a = 0.5 * (1 + math.erf((pa - pb) / (25 * math.sqrt(2)) / math.sqrt(2)))
        out.update({"projA": round(pa, 2), "projB": round(pb, 2), "winA": round(win_a, 3), "lineupsSet": set_lineups})
    return out


def power_rankings(season, rec, through, ros=None):
    """Blend of all-play record, rest-of-season projection, last-3-week average and win %."""
    scores = weekly_scores(season, through)
    ap = {tid: [0, 0] for tid in season["teams"]}
    for wk, s in scores.items():
        for t, v in s.items():
            for u, x in s.items():
                if t != u:
                    ap[t][0 if v > x else 1] += 1 if v != x else 0.5
    recent = sorted(scores)[-3:]
    last3 = {tid: sum(scores[w].get(tid, 0) for w in recent) / len(recent) if recent else 0 for tid in season["teams"]}

    def scaled(values):
        lo, hi = min(values.values()), max(values.values())
        return {k: (v - lo) / (hi - lo) if hi > lo else 0.5 for k, v in values.items()}

    weights = dict(POWER_WEIGHTS)
    ros = ros or {}
    if len(ros) != len(season["teams"]):  # no projections available: share their weight out
        weights.pop("projection")
    total = sum(weights.values())
    ros_s, last3_s = (scaled(ros) if "projection" in weights else {}), scaled(last3)
    out = []
    for tid in season["teams"]:
        w, l = ap[tid]
        games = rec[tid]["w"] + rec[tid]["l"] + rec[tid]["t"]
        parts = {"allPlay": w / (w + l) if w + l else 0,
                 "winPct": (rec[tid]["w"] + 0.5 * rec[tid]["t"]) / games if games else 0,
                 "last3": last3_s[tid], "projection": ros_s.get(tid, 0)}
        score = sum(weights[k] * parts[k] for k in weights) / total
        out.append({"tid": tid, "apW": w, "apL": l, "score": round(score, 4),
                    "last3": round(last3[tid], 2), "ros": round(ros[tid], 2) if tid in ros else None})
    out.sort(key=lambda x: (-x["score"], -rec[x["tid"]]["pf"]))
    return out


def main():
    years = sorted(int(p.stem) for p in RAW.glob("*.json") if p.stem.isdigit() and int(p.stem) >= FIRST)
    seasons = {y: load_season(y) for y in years}
    current = max(years)
    cur = seasons[current]
    # every earlier season is finished; the latest one is finished once its championship game is decided
    title_done = any(g["tier"] == "WINNERS_BRACKET" and g["winner"] and g["wk"] == max(x["wk"] for x in cur["games"])
                     for g in cur["games"])
    # ESPN can post the title score before its final placements; hold the season open until those are in
    ranked = sorted(t["espnRank"] for t in cur["teams"].values()) == list(range(1, len(cur["teams"]) + 1))
    completed = [y for y in years if y < current or (title_done and ranked)]

    # ----- owners -----
    first_seen, last_team = {}, {}
    for y in years:
        for t in seasons[y]["teams"].values():
            first_seen.setdefault(t["owner"], y)
            last_team[t["owner"]] = (y, t["team"])
    ordered = sorted(first_seen, key=lambda o: (first_seen[o], o))
    owners = {o: {"initials": "".join(p[0] for p in o.split()[:2]).upper(), "color": PALETTE[i % len(PALETTE)],
                  "since": first_seen[o], "active": last_team[o][0] == current, "team": last_team[o][1]}
              for i, o in enumerate(ordered)}

    # ----- completed seasons -----
    season_out, at = {}, defaultdict(lambda: defaultdict(float))
    rec_champ, rec_tropny, rec_toilet, rec_hi_season, rec_hi_against = [], [], [], [], []
    for y in completed:
        s = seasons[y]
        rec = reg_records(s)
        rank, notes = final_places(s)
        fmt = playoff_format(y)
        playoff = {g[k] for g in s["games"] if g["tier"] == "WINNERS_BRACKET" for k in ("at", "bt") if g[k] is not None}
        finalists = {tid for tid, r in rank.items() if r <= 2}
        divs = defaultdict(list)
        for tid in sorted(s["teams"], key=by_record(rec)):
            divs[s["teams"][tid]["div"]].append(tid)
        div_winners = {v[0] for v in divs.values()}
        top_scorer = max(s["teams"], key=lambda t: (rec[t]["pf"], rec[t]["w"]))
        last_place = max(rank, key=lambda t: rank[t])
        tropny_tid = None
        if y >= OV["tropny_first_season"]:
            official = OV["tropny_winners"].get(str(y))
            tropny_tid = next((tid for tid, r in rank.items() if r == 7), None)
            if official and s["teams"][tropny_tid]["owner"] != official:
                print(f"WARNING {y}: Tropny by rule is {s['teams'][tropny_tid]['owner']}, official list says {official}")
                tropny_tid = next(tid for tid, t in s["teams"].items() if t["owner"] == official)

        rows = []
        for tid, t in s["teams"].items():
            r = rec[tid]
            rows.append({"owner": t["owner"], "team": t["team"], "div": t["div"], "w": r["w"], "l": r["l"], "t": r["t"],
                         "pf": r["pf"], "pa": r["pa"], "finish": rank[tid], "playoffs": tid in playoff,
                         "divWin": tid in div_winners, "topScorer": tid == top_scorer})
            a = at[t["owner"]]
            a["seasons"] += 1; a["w"] += r["w"]; a["l"] += r["l"]; a["t"] += r["t"]; a["pf"] += r["pf"]; a["pa"] += r["pa"]
            a["finSum"] += rank[tid]; a["po"] += tid in playoff; a["ca"] += tid in finalists; a["ch"] += rank[tid] == 1
            a["div"] += tid in div_winners; a["hi"] += tid == top_scorer; a["tr"] += tid == tropny_tid; a["tb"] += tid == last_place
            rec_hi_season.append({"owner": t["owner"], "team": t["team"], "y": y, "v": r["pf"], "rec": f'{r["w"]}–{r["l"]}', "games": r["w"] + r["l"] + r["t"]})
            rec_hi_against.append({"owner": t["owner"], "team": t["team"], "y": y, "v": r["pa"], "rec": f'{r["w"]}–{r["l"]}', "games": r["w"] + r["l"] + r["t"]})
        rows.sort(key=lambda x: x["finish"])
        season_out[y] = {"teams": rows, "playoffTeams": fmt["teams"], "regWeeks": s["regWeeks"]}

        inv = {r: tid for tid, r in rank.items()}
        ch = inv[1]
        rec_champ.append({"y": y, "owner": s["teams"][ch]["owner"], "team": s["teams"][ch]["team"],
                          "rec": f'{rec[ch]["w"]}–{rec[ch]["l"]}', "ru": s["teams"][inv[2]]["owner"], "game": place_game(s, rank, notes, 1)})
        if tropny_tid is not None:
            ru = inv.get(rank[tropny_tid] + 1)
            rec_tropny.append({"y": y, "owner": s["teams"][tropny_tid]["owner"], "team": s["teams"][tropny_tid]["team"],
                               "ru": s["teams"][ru]["owner"] if ru else None, "game": place_game(s, rank, notes, rank[tropny_tid])})
        rec_toilet.append({"y": y, "owner": s["teams"][last_place]["owner"], "team": s["teams"][last_place]["team"],
                           "rec": f'{rec[last_place]["w"]}–{rec[last_place]["l"]}', "pf": rec[last_place]["pf"]})

    # ----- single-game records (every completed game, including postseason and playoff byes) -----
    scores = []
    for y in years:
        s = seasons[y]
        for g in s["games"]:
            if not g["done"]:
                continue
            kind = "Regular season" if g["tier"] == "NONE" else "Playoff bye" if g["bt"] is None else \
                "Playoffs" if g["tier"] in ("WINNERS_BRACKET", "WINNERS_CONSOLATION_LADDER") else "Consolation"
            for me, tid, v, opp in ((g["a"], g["at"], g["as"], g["b"]), (g["b"], g["bt"], g["bs"], g["a"])):
                if me is None or (kind != "Playoff bye" and v == 0):
                    continue
                row = {"owner": me, "team": s["teams"][tid]["team"], "y": y, "wk": g["wk"], "v": v, "opp": opp, "kind": kind}
                note = next((n["note"] for n in OV.get("score_notes", [])
                             if (n["season"], n["week"], n["owner"]) == (y, g["wk"], me)), None)
                if note:
                    row["note"] = note
                scores.append(row)
    real = [x for x in scores if x["kind"] != "Playoff bye"]
    records = {
        "champions": sorted(rec_champ, key=lambda x: -x["y"]),
        "tropny": sorted(rec_tropny, key=lambda x: -x["y"]),
        "toilet": sorted(rec_toilet, key=lambda x: -x["y"]),
        "hiSeason": sorted(rec_hi_season, key=lambda x: -x["v"])[:10],
        "hiAgainst": sorted(rec_hi_against, key=lambda x: -x["v"])[:10],
        "hiGame": sorted(scores, key=lambda x: -x["v"])[:10],
        "loGame": sorted(real, key=lambda x: x["v"])[:10],
    }

    all_time = []
    for o, a in at.items():
        n = int(a["seasons"])
        all_time.append({"owner": o, "szn": n, "ch": int(a["ch"]), "div": int(a["div"]), "hi": int(a["hi"]),
                         "fin": round(a["finSum"] / n, 2), "w": int(a["w"]), "l": int(a["l"]), "t": int(a["t"]),
                         "pf": round(a["pf"], 2), "pa": round(a["pa"], 2), "tr": int(a["tr"]), "tb": int(a["tb"]),
                         "ca": int(a["ca"]), "po": int(a["po"])})
    all_time.sort(key=lambda r: (-r["po"], -r["ca"], -r["hi"], -r["div"], -r["ch"], -(r["w"] / max(1, r["w"] + r["l"]))))

    # ----- current season -----
    cs = None
    if cur["teams"]:  # kept after the season ends, so Season and Power Rankings show the final standings
        rec = reg_records(cur)
        done_weeks = sorted({g["wk"] for g in cur["games"] if g["tier"] == "NONE" and g["done"]})
        last_week = done_weeks[-1] if done_weeks else 0
        rule = playoff_format(current)["seeding"]
        seeds = seed_teams(cur, rec, rule)
        proj_file = RAW / f"{current}_projections.json"
        proj = json.loads(proj_file.read_text()) if proj_file.exists() else None
        ros = rest_of_season(proj, last_week, cur["regWeeks"])
        pr_now = power_rankings(cur, rec, last_week, ros)
        teams = cur["teams"]
        # movement compares with last week's published ranking (saved because projections can't be recreated later)
        hist_file = ROOT / "data" / "power_history.json"
        hist = json.loads(hist_file.read_text()) if hist_file.exists() else {}
        hist.setdefault(str(current), {})[str(last_week)] = [teams[x["tid"]]["owner"] for x in pr_now]
        hist_file.write_text(json.dumps(hist, indent=1))
        prev_order = hist[str(current)].get(str(last_week - 1))
        if prev_order:
            prev_rank = {tid: prev_order.index(t["owner"]) + 1 for tid, t in teams.items() if t["owner"] in prev_order}
        elif last_week > 1:
            # no saved ranking yet: rebuild last week's using this week's projections as the best stand-in
            prev = power_rankings(cur, reg_records(cur, last_week - 1), last_week - 1, ros)
            prev_rank = {x["tid"]: i + 1 for i, x in enumerate(prev)}
        else:
            prev_rank = {}
        standings = []
        for tid in sorted(teams, key=by_record(rec)):
            r = rec[tid]
            standings.append({"owner": teams[tid]["owner"], "team": teams[tid]["team"], "div": teams[tid]["div"],
                              "w": r["w"], "l": r["l"], "t": r["t"], "pf": r["pf"], "pa": r["pa"], "streak": r["streak"],
                              "seed": seeds.get(tid)})
        week_games = lambda wk: [{"a": g["a"], "b": g["b"], "as": g["as"], "bs": g["bs"], "done": g["done"]}
                                 for g in cur["games"] if g["wk"] == wk and g["bt"] is not None]
        cs = {
            "year": current, "lastWeek": last_week, "nextWeek": last_week + 1, "regWeeks": cur["regWeeks"],
            "seeding": rule, "divisions": sorted({t["div"] for t in teams.values()}),
            "powerWeights": POWER_WEIGHTS, "projWeeks": [last_week + 1, cur["regWeeks"]] if ros else None,
            "motw": matchup_of_the_week(cur, pr_now, proj, last_week + 1) if last_week < cur["regWeeks"] else None,
            "standings": standings,
            "lastResults": week_games(last_week) if last_week else [],
            "upcoming": week_games(last_week + 1) if last_week < cur["regWeeks"] else [],
            "power": [{"owner": teams[x["tid"]]["owner"], "team": teams[x["tid"]]["team"], "apW": x["apW"], "apL": x["apL"],
                       "w": rec[x["tid"]]["w"], "l": rec[x["tid"]]["l"], "pf": rec[x["tid"]]["pf"],
                       "last3": x["last3"], "ros": x["ros"], "score": x["score"],
                       "move": (prev_rank[x["tid"]] - (i + 1)) if x["tid"] in prev_rank else 0}
                      for i, x in enumerate(pr_now)],
        }

    # ----- playoffs: the latest season, once its regular season is over -----
    playoffs = None
    reg_games = [g for g in cur["games"] if g["tier"] == "NONE" and g["bt"] is not None]
    if reg_games and all(g["done"] for g in reg_games):
        rec = reg_records(cur)
        seeds = seed_teams(cur, rec, playoff_format(current)["seeding"])
        field = len(seeds)
        for i, tid in enumerate(t for t in sorted(cur["teams"], key=by_record(rec)) if t not in seeds):
            seeds[tid] = field + 1 + i  # consolation seeds follow record, points for breaking ties
        proj_file = RAW / f"{current}_projections.json"
        proj = json.loads(proj_file.read_text()) if proj_file.exists() else None
        po_weeks = list(range(cur["regWeeks"] + 1, cur["regWeeks"] + 4))

        def projected(tid, week):
            players = (proj or {}).get("teams", {}).get(str(tid))
            if not players or not any(str(week) in p["proj"] for p in players.values()):
                return None
            if proj["currentWeek"] == week:  # lineups in the file were set for this week
                return round(sum(p["proj"].get(str(week), 0) for p in players.values() if p["slot"] not in (20, 21)), 1)
            slot_counts = {int(k): v for k, v in proj["lineupSlotCounts"].items() if int(k) not in (20, 21)}
            return round(best_lineup_points({k: p for k, p in players.items() if p["slot"] != 21}, week, slot_counts), 1)

        # postseason résumés count championship-bracket games only (no 3rd, 5th or other placement games)
        bracket = defaultdict(lambda: [0, 0])
        for y in completed:
            for g in seasons[y]["games"]:
                if g["tier"] == "WINNERS_BRACKET" and g["done"] and g["bt"] is not None:
                    for me, my, opp in ((g["a"], g["as"], g["bs"]), (g["b"], g["bs"], g["as"])):
                        bracket[me][0 if my > opp else 1] += 1
        teams = cur["teams"]
        playoffs = {
            "year": current, "weeks": po_weeks, "fieldSize": field, "projLineupsWeek": (proj or {}).get("currentWeek"),
            "teams": [{"owner": teams[t]["owner"], "team": teams[t]["team"], "div": teams[t]["div"], "seed": s,
                       "w": rec[t]["w"], "l": rec[t]["l"], "t": rec[t]["t"], "pf": rec[t]["pf"]}
                      for t, s in sorted(seeds.items(), key=lambda kv: kv[1])],
            "proj": {teams[t]["owner"]: {str(w): projected(t, w) for w in po_weeks} for t in teams},
            # ESPN adds this to the home team's score in every postseason game; player projections don't include it
            "homeBonus": cur["homeBonus"],
            "home": {str(w): [g["a"] for g in cur["games"] if g["wk"] == w and g["bt"] is not None] for w in po_weeks},
            "resumes": [{"owner": a["owner"], "szn": a["szn"], "ch": a["ch"], "ca": a["ca"], "po": a["po"],
                         "w": bracket[a["owner"]][0], "l": bracket[a["owner"]][1],
                         "titles": sorted(r["y"] for r in rec_champ if r["owner"] == a["owner"])}
                        for a in all_time if a["owner"] in {t["owner"] for t in teams.values()}],
        }

    # ----- head-to-head game log (completed matchups, byes excluded) -----
    h2h = [[g["y"], g["wk"], "R" if g["tier"] == "NONE" else "P" if g["tier"].startswith("WINNERS") else "C",
            g["a"], g["as"], g["b"], g["bs"]] + ([g["note"]] if g.get("note") else [])
           for y in years for g in seasons[y]["games"] if g["done"] and g["bt"] is not None]

    out = {
        "generated": datetime.now(timezone.utc).isoformat(timespec="minutes"),
        "firstSeason": FIRST, "completedThrough": max(completed) if completed else None,
        "owners": owners, "current": cs, "playoffs": playoffs, "seasons": season_out, "records": records,
        "allTime": all_time, "games": h2h, "content": CONTENT,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB): seasons {years[0]}–{years[-1]}, "
          f"{len(h2h)} games, current season {'week ' + str(cs['lastWeek']) if cs else 'none'}")


if __name__ == "__main__":
    main()
