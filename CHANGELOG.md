# Changelog

## Unreleased — initial maintenance patch

- Corrected the README to describe the Gambit Grove project.
- Added contribution and security review documents.
- Fixed chess search cleanup on timeout with `try/finally` undo.
- Improved quiescence search to handle check evasions and terminal positions.
- Removed an incorrect endgame heuristic that could suppress winning material advantages.
- Added worker error propagation and a 30-second request watchdog.

### Not included

- Stockfish integration, stronger position evaluation, verified Elo ratings, and Winning Position Coach are **not yet implemented**.
- No full application build, live gameplay test, or deployment has been completed in this patch.
