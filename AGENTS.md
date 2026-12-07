This is an Expo / React Native app (SDK 58, Expo Router, strict TypeScript) targeting Android, iOS, and web. Prioritize mobile-first patterns, performance, and cross-platform compatibility. It is an **npm** project (`package-lock.json`, no bun) — use `npm`/`npx`, not bun/pnpm/yarn.

## Windows shell gotcha

PowerShell's execution policy blocks `npx` (`npx.ps1` cannot load — verified on this machine). Run `npx.cmd <cmd>` or use npm scripts (`npm start`, `npm run web`, …), which go through the `.cmd` shim and work fine.

## Commands

```bash
npm install
npm start               # expo start (aliases: npm run ios | android | web)
npm test                # jest — suites under tests/ mirror src/
npx tsc --noEmit        # typecheck — the other verification gate
```

- `tsc --noEmit` passes clean on a clean tree (the old pre-existing `app-tabs.web.tsx` error disappeared with that file in SPEC 11).
- **ESLint is not installed** (no `eslint` dep, no config file). `npm run lint` (`expo lint`) will offer to install ESLint and create `eslint.config.js`, modifying `package.json` — only do that if asked.
- `npm run reset-project` is interactive and **destructive**: it moves or deletes all of `src/` and `scripts/`. Never run it unless explicitly asked.
- Add packages with `npx expo install <pkg>` (resolves SDK-compatible versions) — never plain `npm install <pkg>`. Use `npx expo install --fix` to repair version mismatches and `npx expo-doctor` to diagnose config issues.

## Architecture

- Expo Router file-based routing: every file in `src/app/` is a screen, `_layout.tsx` files are navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- **Navigation (SPEC 11)**: the root `src/app/_layout.tsx` loads the fonts (splash held until ready), mounts `AppProviders` and hosts everything in a `Stack` from `expo-router/js-stack` (`headerShown: false`). Tab screens live in the `(tabs)/` group: `src/app/(tabs)/_layout.tsx` uses the **headless `Tabs` from `expo-router/ui`** (not `NativeTabs`) — `TabSlot` renders the active screen, a hidden `TabList` registers the tab routes (`/`, `/purchases`, `/settings`) and the custom `FloatingTabBar` (in `src/shared/presentation/components/app-tabs.tsx`, shared across platforms) renders the prototype's floating pill with `useTabTrigger`. Non-tab routes (`/products/[id]`, `/purchases/new`) live **outside** the group and stack over it as full-screen screens; the headless Tabs would otherwise redirect any non-trigger route back to the initial tab.
- App data flow (SPEC 11): React Query owns all async state — presentation hooks call the use cases injected through `DependenciesProvider` (`src/shared/presentation/providers/dependencies.tsx`, the composition root that seeds the in-memory demo on every boot; `DEMO_TODAY = 2026-11-19`). Zustand stores hold only ephemeral UI state (purchase filters, new-purchase flow, global sheet/toast, default-months preference) — never domain entities. Mutations invalidate via the centralized `QueryKeys`.
- **Platform overrides are used deliberately**: the only remaining web twin is `src/shared/presentation/hooks/use-color-scheme.web.ts` (SSR hydration). `src/shared/presentation/global.css` (web font variables) is imported by `src/shared/presentation/constants/theme.ts`.
- Shared presentation-layer UI primitives (theme tokens, base components, theme hooks) live in `src/shared/presentation/` (`components/`, `constants/`, `hooks/`, `providers/`, `stores/`, `utils/`, `global.css`). Design tokens are `AppPalette` (light/dark) and `AppFonts` in `src/shared/presentation/constants/theme.ts`; the active set comes from `useAppTheme()` (driven by `Settings.theme`, no CSS inversion). Prefer the primitives (`AppButton`, `AppCard`, `AppTextInput`, `AppSegmentedControl`, `AppSwitch`, `AppSheet`, `AppToast`, `AppSkeleton`, `EmptyState`, `ScreenScroll`, `StatusChip`, `CategoryBadge`) over re-rolling styles. Feature-specific UI belongs in `src/<feature>/presentation/components/`, not in `shared`.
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

**Visual verification (SPEC 11)**: the prototype UI is verified against the web app at `402×874`; the 20 official captures plus the `360×800` smoke set live in `playwright/spec-11/`. With `web.output: "server"` (SSR) the HTML arrives pre-rendered **without event listeners**, so always wait for content that depends on query data (`$4.049.940`, `8 compras`, `recibo-product-demo-1.jpg`, …) before interacting — waits on static text race hydration and clicks can land on inert DOM. A full page reload also re-seeds the demo data (deterministic at `2026-11-19`); client-side navigation keeps in-session mutations.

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
