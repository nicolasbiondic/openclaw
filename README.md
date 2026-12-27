# Automation reviews while old run traces are moved

Output behind this OpenClaw pull request: `fix: keep automation reviews running while an update moves old run traces`.

| File | What it has |
| --- | --- |
| `reviews.csv` | One row for each of the 339 reviews: build, start, end, result and how many trace files were written meanwhile |
| `failed-lines.txt` | The log line of every failed review |
| `trace-excerpt.txt` | The three failures from the build with trace lines |

All data is made up. No real account, chat or model provider was used.

## Setup

Linux x86_64, Node 24.22.3, state on a local ext4 disk.

1. With OpenClaw 2026.12.10 from npm, we made four agents. Each had one automation that had run four times.
2. We copied those runs until each agent had 2,500 old sessions with seven trace events each. Once moved, a session's trace file is about 28 KB. On our own Gateway the median is 27 KB.
3. Before each round we restored that state and started a Gateway with the build under test.
4. We ran each agent's automation once more, 15 seconds apart. That is the fifth run, when a review becomes due. The review starts by itself when the run ends.

The model server was a local stand-in that answers at once. We added no pauses or delays.

In `reviews.csv`, `inside_move` is `yes` when the review started after its agent's first trace file was written and ended before the last one. That is the case for all of them.

## Builds

`main` is `fdc26888f78`.

| Name in the CSV | Code | Reviews | Failed |
| --- | --- | --- | --- |
| `main` | unchanged | 80 | 10 |
| `main + this change (trace move)` | the pull request | 80 | 0 |
| `main + log change` | the warning also prints the error, nothing else changes | 72 | 5 |
| `main + #233744` | that pull request at `43ce64c41b7`, plus the log change | 40 | 4 |
| `main + fix offered in #232582` | the two source files of `29a7a7abd40`, plus the log change | 40 | 0 |
| `2026.12.21 + trace lines` | the npm release with extra log lines | 11 | 3 |
| `2026.12.21` | the npm release, unchanged | 16 | 0 |

- The sizes of 80 and 40 were set before we saw any result, and the builds took turns: the first two with each other, and the two with 40 with each other.
- `main + log change` and `2026.12.21 + trace lines` ran until both kinds of failure had shown up.
- The unchanged 2026.12.21 release had no failure in 16 reviews. At the rate of `main` that happens about one time in eight.

## Not tested

Real model providers, PostgreSQL, macOS, Windows, side chats, Advisor reviews and the opt-in trajectory archive guard.
