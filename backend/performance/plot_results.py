"""Turn Locust's stats-history CSV into the report charts and a per-step summary table.
Usage (from backend/): uv run python performance/plot_results.py performance/results/ucpert_stats_history.csv
"""

import csv
import json
import statistics
import sys
from collections import defaultdict

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

TARGET = "GET /plans/{id}/conflicts"
BLUE, ORANGE, INK, INK2, GRID = "#257de0", "#f47230", "#191919", "#666666", "#e6e6e6"


def num(v):
    try:
        return float(v)
    except ValueError:
        return None


with open(sys.argv[1], newline="") as f:
    rows = list(csv.DictReader(f))
t0 = int(rows[0]["Timestamp"])
series = [r for r in rows if r["Name"] == TARGET and num(r["95%"]) is not None]
agg = [r for r in rows if r["Name"] == "Aggregated"]

# per-step summary: steady-state seconds at each user level (skip first 10 s of each step = ramp + window warm-up)
by_users = defaultdict(list)
first_seen = {}
for r in series:
    u, t = int(r["User Count"]), int(r["Timestamp"])
    first_seen.setdefault(u, t)
    if t - first_seen[u] >= 10:
        by_users[u].append(r)
rps_by_users = defaultdict(list)
first_agg = {}
for r in agg:
    u, t = int(r["User Count"]), int(r["Timestamp"])
    first_agg.setdefault(u, t)
    if u and t - first_agg[u] >= 10:
        rps_by_users[u].append(float(r["Requests/s"]))
summary = []
for u in sorted(by_users):
    rs = by_users[u]
    summary.append(
        {
            "users": u,
            "p50_ms": statistics.median(num(r["50%"]) for r in rs),
            "p95_ms_worst_window": max(num(r["95%"]) for r in rs),
            "p95_ms_median_window": statistics.median(num(r["95%"]) for r in rs),
            "total_rps": round(statistics.mean(rps_by_users[u]), 1),
        }
    )
with open("performance/results/step_summary.json", "w") as f:
    json.dump(summary, f, indent=2)
print(json.dumps(summary, indent=2))


def style(ax):
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax.spines[s].set_color(GRID)
    ax.tick_params(colors=INK2, labelsize=9)
    ax.grid(axis="y", color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)


# Chart 1: response time vs users (per step)
fig, ax = plt.subplots(figsize=(7.2, 3.6), dpi=200)
style(ax)
u = [s["users"] for s in summary]
YMAX = 260  # keep the < 200 ms range readable; values above are drawn at the top edge and labelled
p95 = [s["p95_ms_worst_window"] for s in summary]
ax.plot(u, [min(v, YMAX - 8) for v in p95], color=BLUE, lw=2, label="p95 (worst 10 s window)")
for x, v in zip(u, p95, strict=True):
    ax.plot(x, min(v, YMAX - 8), marker="^" if v > YMAX else "o", ms=8 if v > YMAX else 7, color=BLUE)
ax.plot(u, [s["p50_ms"] for s in summary], color=ORANGE, lw=2, marker="o", ms=7, label="p50 (median)")
ax.axhline(200, color=INK2, lw=1.2, ls="--")
ax.text(u[0], 205, "Target: p95 < 200 ms (NFR-PER-01)", color=INK2, fontsize=8.5, va="bottom", ha="left")
for s in summary:
    v = s["p95_ms_worst_window"]
    if v > YMAX:
        ax.annotate(
            f"{v:,.0f} ms\n(off scale)",
            (s["users"], YMAX - 8),
            textcoords="offset points",
            xytext=(-48, -2),
            ha="right",
            va="center",
            fontsize=8.5,
            color=BLUE,
            fontweight="bold",
        )
        continue
    ax.annotate(
        f"{v:.0f}", (s["users"], v), textcoords="offset points", xytext=(0, 8), ha="center", fontsize=8.5, color=INK
    )
ax.set_xlabel("Concurrent virtual users", color=INK2, fontsize=9)
ax.set_ylabel("Response time (ms)", color=INK2, fontsize=9)
ax.set_xticks(u)
ax.set_ylim(0, YMAX)
ax.set_title("GET /plans/{id}/conflicts — response time vs. users", color=INK, fontsize=11, loc="left")
ax.legend(frameon=False, fontsize=8.5, loc="upper left", bbox_to_anchor=(0, 0.72))
fig.tight_layout()
fig.savefig("performance/results/response_time_vs_users.png")

# Chart 2: timeline, two stacked panels sharing x (users | p95), no dual axis
xs = [int(r["Timestamp"]) - t0 for r in series]
fig, (a1, a2) = plt.subplots(2, 1, figsize=(7.2, 4.4), dpi=200, sharex=True, gridspec_kw={"height_ratios": [1, 2]})
for a in (a1, a2):
    style(a)
a1.step([int(r["Timestamp"]) - t0 for r in agg], [int(r["User Count"]) for r in agg], where="post", color=INK2, lw=2)
a1.set_ylabel("Users", color=INK2, fontsize=9)
a1.set_yticks([0, 50, 100])
a1.set_title("Load profile and rolling response time over the 3-minute run", color=INK, fontsize=11, loc="left")
p95t = [num(r["95%"]) for r in series]
a2.plot(xs, [min(v, YMAX - 2) for v in p95t], color=BLUE, lw=2, label="p95")
a2.plot(xs, [min(num(r["50%"]), YMAX - 2) for r in series], color=ORANGE, lw=2, label="p50")
off = [x for x, v in zip(xs, p95t, strict=True) if v > YMAX]
if off:  # the overload after the step to 100 users is far above the scale: shade it and say how high it went
    a2.axvspan(min(off), max(xs), color="#d9d9d9", alpha=0.45, lw=0)
    a2.text(
        (min(off) + max(xs)) / 2,
        55,
        f"p95 off scale:\nup to {max(p95t) / 1000:.0f} s\n(stall, fixed)",
        ha="center",
        va="center",
        fontsize=8,
        color=INK,
    )
a2.axhline(200, color=INK2, lw=1.2, ls="--")
a2.set_ylabel("ms (conflicts endpoint)", color=INK2, fontsize=9)
a2.set_xlabel("Elapsed time (s)", color=INK2, fontsize=9)
a2.set_ylim(0, YMAX)
a2.legend(frameon=False, fontsize=8.5, loc="upper left")
fig.tight_layout()
fig.savefig("performance/results/timeline.png")
