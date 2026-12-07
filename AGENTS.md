This is an Expo / React Native app (SDK 58, Expo Router, strict TypeScript) targeting Android, iOS, and web. Prioritize mobile-first patterns, performance, and cross-platform compatibility. It is an **npm** project (`package-lock.json`, no bun) — use `npm`/`npx`, not bun/pnpm/yarn.

## Windows shell gotcha

PowerShell's execution policy blocks `npx` (`npx.ps1` cannot load — verified on this machine). Run `npx.cmd <cmd>` or use npm scripts (`npm start`, `npm run web`, …), which go through the `.cmd` shim and work fine.

## Commands

```bash
npm install
npm start               # expo start (aliases: npm run ios | android | web)
npx tsc --noEmit        # typecheck — the only configured verification gate
```

- **Known failure**: `tsc --noEmit` exits 2 even on a clean tree — one pre-existing error in `src/shared/presentation/components/app-tabs.web.tsx` (web-only `TabButton` Pressable ref type mismatch). Don't fix it as a side effect; just make sure your changes add no *new* errors.
- **ESLint is not installed** (no `eslint` dep, no config file). `npm run lint` (`expo lint`) will offer to install ESLint and create `eslint.config.js`, modifying `package.json` — only do that if asked.
- **No test framework is configured** (no jest/vitest, no test script).
- `npm run reset-project` is interactive and **destructive**: it moves or deletes all of `src/` and `scripts/`. Never run it unless explicitly asked.
- Add packages with `npx expo install <pkg>` (resolves SDK-compatible versions) — never plain `npm install <pkg>`. Use `npx expo install --fix` to repair version mismatches and `npx expo-doctor` to diagnose config issues.

## Architecture

- Expo Router file-based routing: every file in `src/app/` is a screen, `_layout.tsx` files are navigators. Keep non-route code (components, hooks, utils) outside `src/app/`. The root layout wraps ThemeProvider + splash; the tab bar is `src/shared/presentation/components/app-tabs.tsx` and uses **`NativeTabs` from `expo-router/native-tabs`** — not the JS `Tabs` API. Add tabs there as `<NativeTabs.Trigger name="<route>">`.
- **Platform overrides are used deliberately**: check for a `<name>.web.tsx`/`.web.ts` twin (`app-tabs`, `animated-icon`, `use-color-scheme`) and CSS modules (`animated-icon.module.css`) before changing any cross-platform component. `src/shared/presentation/global.css` (web font variables) is imported by `src/shared/presentation/constants/theme.ts`.
- Shared presentation-layer UI primitives (theme tokens, base components, theme hooks) live in `src/shared/presentation/` (`components/`, `constants/`, `hooks/`, `global.css`). Design tokens (Colors, Spacing, …) live in `src/shared/presentation/constants/theme.ts`. Prefer `ThemedText`/`ThemedView` (`type`, `themeColor` props) and `useTheme()` over hard-coded colors. Feature-specific UI belongs in `src/<feature>/presentation/components/`, not in `shared`.
- Import aliases: `@/*` → `src/*`, `@/assets/*` → `assets/*` (tsconfig paths).

## Expo SDK 58 quirks

- Don't trust your training data for Expo/RN APIs — they change every SDK release. Check the versioned docs (https://docs.expo.dev/versions/v58.0.0/) or the doc index with LLM corrections (https://docs.expo.dev/llms.txt) and follow its links; never answer from memory.
- `experiments.typedRoutes` is on: route types are generated into `.expo/types` when the dev server starts. To regenerate them without starting a server, run `npx expo customize tsconfig.json`.
- `experiments.reactCompiler` is on: components are auto-memoized. Keep render pure (Rules of React) and don't reach for manual `useMemo`/`useCallback` by default.
- No `ios/` or `android/` directories (Continuous Native Generation) — never create or edit them; configure native behavior in `app.json` and config plugins.
- Runs in Expo Go with current dependencies, but Expo Go only bundles its own native modules — after adding a library with native code you need a dev build (`npx expo run:ios|android`). EAS is **not** configured yet (no `eas.json`).
- Prefer first-party Expo modules (`expo-*`) over third-party libraries.

## Playwright MCP

The `playwright` MCP server (`@playwright/mcp`) is configured **locally** in `opencode.json` over stdio. It runs via `npx.cmd` (plain `npx` is blocked by PowerShell's execution policy) and uses the system-installed Chrome (default channel), so no browser download is needed.

**Everything created with Playwright must live inside `playwright/` at the repo root** — screenshots, downloads, traces, videos, PDFs, scripts, and configs. The server passes `--output-dir playwright`, which only covers auto-named files; when a tool takes an explicit file name, prefix it with `playwright/` (e.g. `playwright/home.png`). See `playwright/README.md`.

## Supabase MCP

The `supabase` MCP server is configured **globally** in `~/.config/opencode/opencode.jsonc` (not in this repo's `opencode.json`) as a remote server pointing at `mcp.supabase.com/mcp`, linked to one specific project (`project_ref=ckwewqbmryscqwsnwnrz`) with features `docs, account, database, debugging, development, functions, branching`. It authenticates via OAuth on first use — if its tools start returning auth errors, the session expired and needs re-login.

- Use it for backend/database work on the linked project: inspect the actual schema before writing SQL, execute queries, list/apply migrations, read logs (debugging), manage edge functions and preview branches, and search Supabase docs.
- **Skills**: load the `supabase` skill for ANY Supabase task, and `supabase-postgres-best-practices` before creating/altering tables, writing migrations/RLS/indexes/functions, or when diagnosing slow queries, locks, or timeouts.
- The app has no Supabase client dependency yet — when it does, install it with `npx expo install @supabase/supabase-js`, never plain `npm install`.

## Spec-driven workflow

`.agents/skills/` (tracked by `skills-lock.json`) installs the `spec` and `spec-impl` skills for spec-driven development.

- **Every spec must be created inside `specs/` at the project root** — never anywhere else (not the repo root itself, `src/`, or `docs/`). This applies to the `spec` skill and to any spec written by hand.
- Follow the naming and numbering already present in `specs/` when adding a new spec.
- `spec-impl` only runs on a spec whose state is "Approved"; it creates a git branch named after the spec and implements it step by step.
