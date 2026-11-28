
## 2026-11-27
- Outcome: finished rebase of device-management onto 5660ccc (docker-compose.yml: kept upstream node:24 / `npm run start`), merged origin/main (Next 16 / React 19, signal history, survey, speedtest). Pushed as `feature/device-management-next16`.
- Conflicts resolved: Dockerfile (kept `/app/data` + `/app/.data`), tsconfig include (main's), use-router-data (both hook sets), router-api/login/logout (branch's reauth + persistent cookies, made async for Next 16 `cookies()`).
- Verification: `npx tsc --noEmit` clean. `npm run lint`: 4 `react-hooks/set-state-in-effect` errors in `src/components/device-sheet.tsx` (new React 19 lint rule vs branch code) — not fixed. Not run: app, tests.
- Follow-up: fix device-sheet effects; confirm `/app/data` vs `/app/.data` volume mounts.
