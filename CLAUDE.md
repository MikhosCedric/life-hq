# Life HQ

Personal Tauri v2 desktop app for money and body tracking: quick-capture palette, tray icon, `Ctrl+Shift+Space` global shortcut. Kept separate from Axiis on purpose.

## Commands
- `npm run tauri dev`: run the desktop app (starts Vite on :5179).
- `npm run dev`: frontend only in a browser. Open `http://localhost:5179/#demo` for sample data without signing in (dev builds only).
- `npm test`: Vitest (capture parser).
- `npm run build`: type-check and build the frontend. `npm run tauri build` makes the Windows installer.

## Layout
- `src/lib/parse.ts`: pure quick-capture parser. Add new capture forms here with a test in `parse.test.ts`.
- `src/lib/data.ts`: every Supabase query; rows are mapped to the domain types in `src/lib/types.ts`.
- `src/ui/`: React components. Three pages: `TodayView` (dashboard), `MoneyPage`, `BodyPage`. Pieces used on more than one page live in `shared.tsx`. Styling is one file, `src/styles.css`.
- `src-tauri/src/lib.rs`: tray, global shortcut, close-to-tray.
- `supabase/migrations/`: schema. Supabase project ref `xljxeijxytdtnyrxwsdm`. Every table has RLS `user_id = auth.uid()`.

## Rules
- Money is integer centavos (`Centavos` type). Never store or sum floating pesos.
- Dates are local: use `src/lib/dates.ts`, never `toISOString()` for a calendar day.
- Secrets: `.env` holds only the public Supabase URL and publishable key. Never add the service-role key.
