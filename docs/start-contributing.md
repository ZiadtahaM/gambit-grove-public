# Start contributing to Gambit Grove

Gambit Grove is a chess academy with a playable board, a browser chess engine, and guided lessons. A small fix with a reproducible example is welcome.

| Starter task | What a first contribution could deliver |
| --- | --- |
| Chess rules regression | Add a focused test for castling through check, en passant, or underpromotion using a small board position. |
| Keyboard access | Verify that a player can select a piece and move it using the keyboard. Improve the focus indicator or square announcement where needed. |
| Lesson clarity | Pick one lesson and check that its diagrams, instructions, and accepted moves agree. Include the position and expected move in the report. |
| Mobile layout | Reproduce a crowded board or control at a 390 px viewport and fix it without changing desktop behavior. |

For a bug report, include the page, browser, steps to reproduce, and the expected result. A chess position in FEN or a short move sequence helps with gameplay bugs. Please use synthetic data and leave keys, recordings, and account details out of reports.

Run `pnpm test` and `pnpm build` from `frontend/`. The existing Playwright suite exercises a local browser with simulated services and can run without live Clerk or AI credentials. See [contribution guidelines](../CONTRIBUTING.md) and the [security policy](../SECURITY.md).
