"""Scores opening charts by the simulated value of each hand. Usage: python3 compare.py [training deals] [deals per hand]"""
import os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from math import sqrt
from pathlib import Path

HERE = Path(__file__).parent
RANKS = "AKQJT98765432"
CELLS = [RANKS[min(r, c)] + RANKS[max(r, c)] + ("" if r == c else "s" if r < c else "o") for r in range(13) for c in range(13)]
COMBOS = {h: 6 if len(h) == 2 else 4 if h[2] == "s" else 12 for h in CELLS}

EARLY = {
    "PokerSkill": "44+ A3s+ K7s+ Q9s+ J9s+ T8s+ 98s 76s AJo+ KQo",
    "CardPlayer": "66+ ATs+ A5s A4s KJs+ QJs JTs AQo+ KQo",
    "PokerStrategy": "55+ ATs+ KTs+ QTs+ J9s+ T8s+ 97s+ 87s 76s AJo+ KQo",
    "PokerNews": "66+ ATs+ KQs AQo+",
}
DEALER = {
    "PokerSkill": "22+ A2s+ K2s+ Q2s+ J4s+ T6s+ 96s+ 85s+ 74s+ 64s+ 53s+ 43s A5o+ K8o+ Q9o+ J9o+ T9o 98o",
    "CardPlayer": "22+ A2s+ K9s+ Q9s+ J9s+ T8s+ A9o+ KTo+ QTo+ JTo",
    "PokerStrategy": "22+ A2s+ K2s+ Q2s+ J3s+ T3s+ 94s+ 84s+ 73s+ 63s+ 53s+ 43s A2o+ K5o+ Q7o+ J7o+ T6o+ 96o+ 86o+ 76o 65o",
}
# The first version of this chart, before it was simplified.
OLD = "".join("""PPPPPGGGGGGGG PPPPPGGYYYYYY PGPPPGGYYYFFF GGGPPGGYYFFFF GGGGPGGYYFFFF YYYYYGGGYYFFF YYYYYYGGGYFFF
YFFFFYYGGGYFF YFFFFFYYYGGYF YFFFFFFYYYGGY YFFFFFFFYYYGY YFFFFFFFFYYYY YFFFFFFFFFFFY""".split())


def expand(text):
    hands = set()
    for part in text.split():
        plus, part = part.endswith("+"), part.rstrip("+")
        low = RANKS.index(part[1])
        if part[0] == part[1]:
            hands |= {r + r for r in (RANKS[: low + 1] if plus else part[1])}
        else:
            high = RANKS.index(part[0])
            hands |= {part[0] + RANKS[i] + part[2] for i in (range(high + 1, low + 1) if plus else [low])}
    return hands


def colored(chart, letters):
    return {h for h, c in zip(CELLS, chart) if c in letters}


def current_chart():
    code = 'import {HANDS} from "./js/chart.js"; console.log(HANDS.map((h) => h.color).join(""))'
    return subprocess.run(["node", "--input-type=module", "-e", code], cwd=HERE.parent, capture_output=True, text=True, check=True).stdout.strip()


def simulate(binary, training, deals):
    """Three independent runs at once: two of players who learned the game, one of friends who call too much."""
    runs = [("learned", 1), ("learned", 2), ("loose", 3)]
    threads = max(1, ((os.cpu_count() or 4) - 2) // len(runs))
    def run(job):
        command = [binary, str(job[1]), job[0], str(training), str(deals), str(threads)]
        return job[0], subprocess.run(command, capture_output=True, text=True, check=True).stdout
    sums, opens = {}, {}
    with ThreadPoolExecutor(len(runs)) as workers:
        for pool, out in workers.map(run, runs):
            for line in out.splitlines():
                parts = line.split()
                if parts[0] == "open":
                    opens.setdefault((pool, int(parts[1])), {}).setdefault(CELLS[int(parts[2])], []).append(float(parts[3]))
                    continue
                cell = sums.setdefault((pool, int(parts[0])), {}).setdefault(CELLS[int(parts[1])], [0, 0, 0])
                for i, v in enumerate(parts[2:]):
                    cell[i] += float(v)
    values = {key: {h: (t / n, sqrt((q / n - (t / n) ** 2) / n)) for h, (n, t, q) in cells.items()} for key, cells in sums.items()}
    return values, {key: {h: sum(v) / len(v) for h, v in cells.items()} for key, cells in opens.items()}


def percent(hands):
    return sum(COMBOS[h] for h in hands) / 13.26


def score_open(values, charts):
    ideal = sum(COMBOS[h] * max(0, v) for h, (v, _) in values.items())
    rows = []
    for name, hands in charts.items():
        gain = sum(COMBOS[h] * values[h][0] for h in hands)
        error = sqrt(sum((COMBOS[h] * values[h][1]) ** 2 for h in hands))
        agree = percent(h for h in CELLS if (h in hands) == (values[h][0] > 0))
        rows.append((gain, f"| {name} | {percent(hands):.0f}% | {gain / 13.26:.1f} ± {2 * error / 13.26:.1f} | {100 * gain / ideal:.0f}% | {agree:.0f}% |"))
    print("| Chart | Hands raised | Profit, BB per 100 deals | Share of the best possible | Same decision as the simulation |\n|---|---|---|---|---|")
    print("\n".join(row for _, row in sorted(rows, reverse=True)))
    print(f"\nSimulation itself would raise {percent(h for h in CELLS if values[h][0] > 0):.0f}% of hands.")


def listing(hands, values):
    return ", ".join(f"{h} {values[h][0]:+.2f}" for h in sorted(hands, key=lambda h: -values[h][0])) or "none"


def main():
    training, deals = (int(a) for a in (sys.argv[1:] + ["8000000", "60000"][len(sys.argv) - 1:]))
    chart = current_chart()
    with tempfile.TemporaryDirectory() as folder:
        binary = f"{folder}/simulate"
        subprocess.run(["cc", "-O3", "-o", binary, str(HERE / "simulate.c"), "-lm", "-lpthread"], check=True)
        results, opens = simulate(binary, training, deals)
    for pool in ("learned", "loose"):
        frequencies = [f"{sum(COMBOS[h] * p for h, p in opens[pool, seat].items()) / 13.26:.0f}%" for seat in range(5)]
        print(f"\n## {pool} opponents\n\nLearned raising frequency, first seat to small blind: {', '.join(frequencies)}")
        for spot, (title, sources, letters) in enumerate((("Acting first", EARLY, "P"), ("Dealer", DEALER, "PGY"))):
            values = results[pool, spot]
            mine = colored(chart, letters)
            charts = {n: expand(t) for n, t in sources.items()}
            charts |= {"This trainer": mine, "This trainer, first version": colored(OLD, letters)}
            if spot == 0:
                charts["This trainer, first version"] |= {"99", "88", "AJo", "KQo"}
            print(f"\n### {title}\n")
            score_open(values, charts)
            clear = lambda h: abs(values[h][0]) > 2 * values[h][1]
            print("\nRaised here but losing:", listing([h for h in mine if values[h][0] < 0 and clear(h)], values))
            print("\nFolded here but winning:", listing([h for h in CELLS if h not in mine and values[h][0] > 0 and clear(h)], values))
        if pool == "loose":
            continue  # these players never learn to answer a re-raise, so the numbers would mislead
        call, again = results[pool, 2], results[pool, 3]
        print("\n### Dealer facing a raise (fold = 0)\n\n| Hand | Call | Raise again |\n|---|---|---|")
        for h in "AA KK QQ JJ TT 99 88 77 66 55 44 33 22 AKs AKo AQs AQo AJs AJo KQs KQo A5s".split():
            print(f"| {h} | {call[h][0]:+.2f} | {again[h][0]:+.2f} |")
    print("\nLargest standard error:", max(round(e, 3) for t in results.values() for _, e in t.values()))


main()
