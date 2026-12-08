This is an Expo / React Native app (SDK 58, Expo Router, strict TypeScript) targeting Android, iOS, and web. Prioritize mobile-first patterns, performance, and cross-platform compatibility. It is an **npm** project (`package-lock.json`, no bun) — use `npm`/`npx`, not bun/pnpm/yarn.

## Windows shell gotcha

PowerShell's execution policy blocks `npx` (`npx.ps1` cannot load — verified on this machine). Run `npx.cmd <cmd>` or use npm scripts (`npm start`, `npm run web`, …), which go through the `.cmd` shim and work fine.

## Commands

```bash
npm install
npm start               # expo start (Metro dev server)
npm run android         # expo run:android — native dev build (SPEC 13; needs Android SDK + emulator/device)
npm run ios             # expo run:ios — requires macOS/Xcode (not possible on this Windows machine)
npm run web             # expo start --web
npm test                # jest — suites under tests/ mirror src/
npx tsc --noEmit        # typecheck — the other verification gate
```

- `tsc --noEmit` passes clean on a clean tree. If the typed-routes union ever rejects `/` or `/purchases` again, regenerate `.expo/types` with `npx.cmd expo customize tsconfig.json` (stale generated types were the historical culprit, not the code).
- **ESLint is not installed** (no `eslint` dep, no config file). `npm run lint` (`expo lint`) will offer to install ESLint and create `eslint.config.js`, modifying `package.json` — only do that if asked.
- `npm run reset-project` is interactive and **destructive**: it moves or deletes all of `src/` and `scripts/`. Never run it unless explicitly asked.
- Add packages with `npx expo install <pkg>` (resolves SDK-compatible versions) — never plain `npm install <pkg>`. Use `npx expo install --fix` to repair version mismatches and `npx expo-doctor` to diagnose config issues.

## Architecture

- Expo Router file-based routing: every file in `src/app/` is a screen, `_layout.tsx` files are navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- **Navigation (SPEC 11/12)**: the root `src/app/_layout.tsx` loads the fonts, mounts `AppProviders` (which composes the SQLite-backed app asynchronously) and hosts everything in a `Stack` from `expo-router/js-stack` (`headerShown: false`); the splash is held until fonts AND the composition are ready. Tab screens live in the `(tabs)/` group: `src/app/(tabs)/_layout.tsx` uses the **headless `Tabs` from `expo-router/ui`** (not `NativeTabs`) — `TabSlot` renders the active screen, a hidden `TabList` registers the tab routes (`/`, `/purchases`, `/settings`) and the custom `FloatingTabBar` (in `src/shared/presentation/components/app-tabs.tsx`, shared across platforms) renders the prototype's floating pill with `useTabTrigger`. Non-tab routes (`/products/[id]`, `/purchases/new`) live **outside** the group and stack over it as full-screen screens; the headless Tabs would otherwise redirect any non-trigger route back to the initial tab.
- App data flow (SPEC 12): React Query owns all async state — presentation hooks call the use cases injected through `AppDependenciesProvider` (`src/shared/presentation/providers/dependencies.tsx`), which awaits `createAppDependencies()` from the real composition root (`src/shared/infrastructure/composition/app-dependencies.ts`): it opens SQLite ONCE via `openDatabase()` (`mis-garantias.db`, `PRAGMA foreign_keys = ON`, migrations applied, `DATABASE_VERSION = 4`), wires the eight SQLite repositories with `SystemClock`/`UuidIdGenerator` (expo-crypto)/`SQLiteTransactionManager`, and `close()`s the connection on unmount. The splash stays up until fonts AND the composition are ready (`onDependenciesReady`). Zustand stores hold only ephemeral UI state (purchase filters, new-purchase flow, global sheet/toast) — never domain entities; `defaultWarrantyMonths` lives in `Settings`, not in a store. Mutations invalidate via the centralized `QueryKeys`. Jest suites never touch real SQLite: repository doubles live in `tests/helpers/fake-persistence.ts` and the prototype scenario in `tests/helpers/demo-scenario.ts`.
- **SPEC 13 capabilities are ports injected from the same composition root**: `FileStorage` (app documents dir on native, IndexedDB on web with `web-file://<id>` URIs), `ReceiptTextExtractor` (ML Kit Latin on native, tesseract.js on web) behind `ReadReceiptUseCase`, `NotificationScheduler` (expo-notifications on native, explicit degradation on web — never simulated), `ClaimDocumentRenderer` (expo-print + expo-sharing on native, browser print on web) and `BackupFileGateway` (share sheet + document picker on native, download + file input on web) behind `CreateBackupUseCase`/`RestoreBackupUseCase` (the `src/backups/` module, wired to Ajustes with restore confirmation). **System categories are immutable seeds**: the schema's `categories_system_delete_guard`/`categories_system_update_guard` triggers abort any delete/update of `is_system` rows — use cases must skip them (restore does; demo restore reuses stores/categories) and the Jest fakes do NOT enforce this, so a violation only surfaces on real SQLite.
- **Platform overrides are used deliberately**: the only remaining web twin is `src/shared/presentation/hooks/use-color-scheme.web.ts` (SSR hydration). `src/shared/presentation/global.css` (web font variables) is imported by `src/shared/presentation/constants/theme.ts`.
- Shared presentation-layer UI primitives (theme tokens, base components, theme hooks) live in `src/shared/presentation/` (`components/`, `constants/`, `hooks/`, `providers/`, `stores/`, `utils/`, `global.css`). Design tokens are `AppPalette` (light/dark) and `AppFonts` in `src/shared/presentation/constants/theme.ts`; the active set comes from `useAppTheme()` (driven by `Settings.theme`, no CSS inversion). Prefer the primitives (`AppButton`, `AppCard`, `AppTextInput`, `AppSegmentedControl`, `AppSwitch`, `AppSheet`, `AppToast`, `AppSkeleton`, `EmptyState`, `ScreenScroll`, `StatusChip`, `CategoryBadge`, `ConfirmSheet`) over re-rolling styles. Feature-specific UI belongs in `src/<feature>/presentation/components/`, not in `shared`.
- Import aliases: `@/*` → `src/*`, `@/assets/*` → `assets/*` (tsconfig paths).

## Expo SDK 58 quirks

- Don't trust your training data for Expo/RN APIs — they change every SDK release. Check the versioned docs (https://docs.expo.dev/versions/v58.0.0/) or the doc index with LLM corrections (https://docs.expo.dev/llms.txt) and follow its links; never answer from memory.
- `experiments.typedRoutes` is on: route types are generated into `.expo/types` when the dev server starts. To regenerate them without starting a server, run `npx expo customize tsconfig.json`.
- `experiments.reactCompiler` is on: components are auto-memoized. Keep render pure (Rules of React) and don't reach for manual `useMemo`/`useCallback` by default.
- No `ios/` or `android/` directories (Continuous Native Generation) — never create, hand-edit or commit them; configure native behavior in `app.json` and config plugins. `npx expo run:android` (SPEC 13) generates `android/` locally as a build artifact — it stays gitignored (`/android` in `.gitignore`) and can be regenerated freely.
- **Dev builds (SPEC 13)**: the app no longer runs fully in Expo Go — `rn-mlkit-ocr`, the `expo-camera` viewfinder, `expo-print` and friends need a native dev build (`npm run android`). On this Windows machine use the Android Studio JBR as JDK: the system `JAVA_HOME` (JDK 25) breaks Gradle — point `JAVA_HOME` to `C:\Program Files\Android\Android Studio\jbr` (Java 21) before running the build. First `expo run:android` also syncs tracked files (adds `android.package`/permissions to `app.json`, rewrites the `android`/`ios` npm scripts to `expo run:*`) — keep those syncs, they are CGN canon. `expo run:ios` requires macOS/Xcode; the iOS checklist is pending until run from a Mac. EAS is **not** configured (no `eas.json`).
- **Windows gotcha — spaces in the repo path break the native build**: this repo lives under `...\Proyectos Personales\Arquitectura Limpia con IA\mis-garantias`, and ninja/CMake (`react-native-screens` first) fail with `ninja: error: mkdir(CMakeFiles/....dir/C_/Users/.../Proyectos_Personales/...)`. Build from the space-free junction instead: `C:\Users\Usuario\mis-garantias` (a junction to the real folder). If a previous build died mid-CMake, delete the zombie `.cxx` dirs first — plain `Remove-Item` fails on their mangled long paths; `cmd /c rd /s /q "\\?\<full path>"` works.
- Prefer first-party Expo modules (`expo-*`) over third-party libraries.

## Playwright MCP

The `playwright` MCP server (`@playwright/mcp`) is configured **locally** in `opencode.json` over stdio. It runs via `npx.cmd` (plain `npx` is blocked by PowerShell's execution policy) and uses the system-installed Chrome (default channel), so no browser download is needed.

**Everything created with Playwright must live inside `playwright/` at the repo root** — screenshots, downloads, traces, videos, PDFs, scripts, and configs. The server passes `--output-dir playwright`, which only covers auto-named files; when a tool takes an explicit file name, prefix it with `playwright/` (e.g. `playwright/home.png`). See `playwright/README.md`.

**Visual verification (SPEC 11/12)**: the UI is verified against the web app at `402×874`. SPEC 11 captures live in `playwright/spec-11/` (prototype against the demo data); SPEC 12 captures live in `playwright/spec-12/` (empty base, persistence, confirmations, restore). With `web.output: "server"` (SSR) the HTML arrives pre-rendered **without event listeners**, so always wait for content that depends on query data (`Dinero protegido`, `8 compras`, …) before interacting — waits on static text race hydration and clicks can land on inert DOM. Since SPEC 12 the data is REAL: a full page reload PERSISTS everything (SQLite in browser storage); "Restaurar datos de ejemplo" (with confirmation) is the only way back to the prototype dataset. Use an isolated browser context (`browser_tabs` + `isolatedContext`) to simulate a fresh install.

**SPEC 13 verification** lives in `playwright/spec-13/`: web captures (simulated camera permission/rejection via `getUserMedia` stubs, gallery+OCR with the `fixtures/recibo-*.png` receipts, browser-print alternative, backup round-trip) plus the **native checklists** (`checklist-android.md`, `checklist-ios.md`). Two timing tricks proven there: app toasts auto-dismiss at 2.6 s — to capture them visually, extend only the toast timer in-page (patch `setTimeout` for the 2600 ms delay) before triggering; and textbox values don't appear in `innerText` — read them via `page.evaluate` on the inputs.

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
