# Arcot Smart Bollard — 90-Point Checklist Re-Audit

Date: 2026-08-13

Status legend:
- **PASS** — satisfied in the current source.
- **PATCHED** — gap found in the supplied ZIP and patched in this revision.
- **PARTIAL_BACKEND** — frontend is correct as far as supplied contracts allow; backend data/route support is required.
- **PARTIAL_RUNTIME** — source implementation is present; live browser/device verification is still required.
- **PARTIAL_ENV** — validation is blocked by the execution environment rather than a known source failure.

| # | Requirement | Status | Evidence / result |
|---:|---|---|---|
| 1 | Primary objective | **PATCHED** | UI now uses premium light surfaces, dedicated mobile app mode, redesigned login, fleet cards and management drawer. |
| 2 | Existing technology | **PASS** | React + TypeScript + Vite + Tailwind + React Router + Lucide retained; no framework replacement. |
| 3 | Existing routes | **PASS** | /login, /user and /admin remain; ProtectedRoute still enforces user/admin roles. |
| 4 | Backend/API contract | **PATCHED** | Same-origin /api retained; physical bulb endpoints retained; human-readable Bollard IDs retained. Existing Bollard persistence payloads light_on and rgb are preserved; physical OFF is no longer blocked by persistence failure. Backend runtime still required for final contract proof. |
| 5 | Audit first | **PASS** | Pages, services, auth, device commands, admin, mobile and reusable components were inspected before patching. |
| 6 | Design language | **PASS** | Light UI with cool gray, navy, blue accents, emerald/amber/rose status tones retained. |
| 7 | Visual quality | **PATCHED** | Added layered premium surfaces, compact admin cards, drawer, skeleton loading, focus states, disabled states and restrained motion. |
| 8 | Responsive breakpoint philosophy | **PASS** | Desktop/tablet/mobile Tailwind layouts are separate; user mobile is a dedicated component, not a desktop stack. |
| 9 | Login page | **PATCHED** | Desktop two-column product/login composition added; mobile remains single-column/minimal; existing auth/register functionality preserved. |
| 10 | User desktop application | **PASS** | Desktop control center has device context, dominant light controls, status and overview. |
| 11 | Desktop header | **PASS** | Arcot identity, connection/session context, profile and logout preserved in slim header. |
| 12 | Bollard selector | **PATCHED** | Device lists come only from the backend. A single assignment is labelled `Bollard 1`; when the same user has multiple assignments the compact selector lists `Bollard 1`, `Bollard 2`, etc. while preserving each real human-readable BLD ID. |
| 13 | User desktop light control | **PATCHED** | Desktop now follows the supplied website reference: large Current Light Colour preview, Quick Colours, prominent Power control, circular HSV picker, HEX field, Brightness and RGB sliders, all wired to the existing API callbacks. |
| 14 | Circular RGB colour control | **PATCHED** | Reusable pointer/touch/keyboard HSV wheel added and used on desktop and mobile; browser color input is no longer the primary interaction. |
| 15 | Selected colour display | **PASS** | Wheel center and desktop fields show HEX/RGB with immediate preview. |
| 16 | Light power control | **PATCHED** | Mobile now has a prominent circular power control; desktop retains clear switch; OFF de-emphasizes colour/brightness controls. |
| 17 | Brightness | **PATCHED** | Large slider with low/high sun icons, 0–100 UI mapped to 0–255 backend; debounced; disabled when light/device is unavailable. |
| 18 | Colour presets | **PATCHED** | Warm White, Cool White, Red, Orange, Yellow, Green, Cyan, Blue, Purple and Pink added as circular selectable swatches. |
| 19 | Device status area | **PASS** | ID, location, connection, light, Gemini and last-updated state are visible without exposing DB IDs. |
| 20 | Mobile experience | **PASS** | Dedicated MobileUserPortal with app shell, sticky header and fixed navigation. |
| 21 | Mobile app structure | **PASS** | No desktop sidebar; compact header + current screen + fixed 3-tab bottom nav. |
| 22 | Mobile light page | **PATCHED** | Mobile Light is now a dedicated phone-only Colour Studio screen. Full admin-style RGB/HEX forms, Reset and Save buttons were removed from the phone Light tab; only controls that directly change the physical light remain. |
| 23 | Mobile light power button | **PATCHED** | The ON/OFF button is placed inside the centre of the circular RGB wheel, shows ON/OFF/WAIT, and calls the same real update path used by desktop. |
| 24 | Mobile colour wheel | **PASS** | Touch/pointer wheel uses touch-none, pointer capture, responsive sizing, live preview and shared HSV/RGB logic. |
| 25 | Mobile brightness | **PATCHED** | Brightness sits directly below power and uses a large touch-friendly slider. |
| 26 | Mobile quick colours | **PATCHED** | Horizontal scroll row of circular presets with hidden scrollbar and selected state. |
| 27 | Mobile light connection feedback | **PASS** | Compact contextual messages are used for applying/success/failure; no alert storm during drag. |
| 28 | Gemini mobile page | **PATCHED** | Gemini Assistant screen, access status, suggestion chips, question input, response card and usage refresh are present. |
| 29 | Gemini disabled state | **PATCHED** | Question controls are hidden when disabled and replaced by a dedicated Gemini Access Disabled message. |
| 30 | Mobile overview | **PASS** | Device/service/subscription/usage information is grouped and real backend fields only are shown. |
| 31 | Desktop overview | **PASS** | Structured multi-column device/service/subscription state is present. |
| 32 | User subscription presentation | **PARTIAL_BACKEND** | Active/expiring/expired states and days remaining are supported. Exact expiry date is not fabricated because the current frontend DTO does not receive one. |
| 33 | Admin design | **PATCHED** | Admin changed from giant edit panels to fleet monitoring cards + advanced management drawer. |
| 34 | Admin desktop structure | **PATCHED** | Heading, 4 KPI summary, search/filter toolbar and responsive fleet grid implemented. |
| 35 | Admin summary | **PATCHED** | Total, Online, Offline and Expiring Soon metrics implemented. |
| 36 | Admin Bollard card | **PATCHED** | Default card is minimal: ID/name/location/status, Light, Gemini, subscription, colour indicator and Manage. |
| 37 | Admin card visual design | **PATCHED** | Responsive 1/2/3-column grid, compact hierarchy, subtle border/shadow and status dot. |
| 38 | Admin light toggle | **PATCHED** | Quick Light toggle acts immediately, shows busy state, prevents repeated submissions and uses verified physical command path. |
| 39 | Admin Gemini toggle | **PATCHED** | Quick Gemini toggle is directly available on card and persists through generic Bollard PATCH/read-back. |
| 40 | Admin subscription | **PASS** | Cards show days/expired/unavailable only; editing remains in Manage drawer. |
| 41 | Admin manage/detail view | **PATCHED** | Manage opens a right-side drawer on desktop without route navigation. |
| 42 | Admin management drawer | **PATCHED** | Device, services, colour, subscription, reset/save and backend-confirmed editing live in the drawer. |
| 43 | Admin mobile experience | **PATCHED** | Management drawer becomes a full-screen mobile sheet; default fleet remains compact cards. |
| 44 | Search and filters | **PATCHED** | Search by ID/name/location plus All/Online/Offline/Expiring/Expired filters. |
| 45 | Online/offline status | **PASS** | Consistent small status dot/label treatment used in fleet cards and device views. |
| 46 | Last updated | **PASS** | Backend-provided readable last-updated text is preserved rather than fabricated. |
| 47 | Loading experience | **PATCHED** | LoadingState now renders skeleton UI instead of plain Loading text/spinner. |
| 48 | Error experience | **PASS** | Errors use compact inline alerts/messages and retry paths without destroying the layout. |
| 49 | Device command feedback | **PATCHED** | Power/colour/brightness show sending/success/failure; RGB remains debounced. |
| 50 | Optimistic state vs confirmation | **PATCHED** | OFF/ON is physically commanded, physical status is read back, one idempotent retry is used on mismatch, desired state is read back from Django, and failures roll back. |
| 51 | Micro-interactions | **PASS** | Transitions remain restrained; reduced-motion support is present. |
| 52 | Mobile bottom navigation | **PATCHED** | Exactly Light, Gemini and Overview are rendered in a fixed dark rounded navigation bar matching the supplied phone reference, with a white/blue active tab and safe-area padding. |
| 53 | Mobile header | **PATCHED** | Phone header now follows the supplied reference: Arcot lightning tile, compact ARCOT SMART BOLLARD label, Bollard N / BLD selector, and a small square logout icon. |
| 54 | Desktop navigation | **PASS** | Dashboard/Overview desktop tabs remain immediately accessible. |
| 55 | Typography | **PASS** | Hierarchy follows roughly 12–32px scale with controlled weights. |
| 56 | Spacing system | **PASS** | Tailwind spacing is consistent and does not rely on arbitrary random spacing for primary layout. |
| 57 | Border radius | **PASS** | Controlled 10–20px style for most surfaces/buttons; circular only where appropriate. |
| 58 | Shadows | **PASS** | Subtle low-opacity elevation is used; stronger elevation reserved for drawer/floating nav. |
| 59 | Accessibility | **PATCHED** | Semantic buttons/labels/ARIA/focus states/touch targets retained; colour wheel now has keyboard controls and value text. |
| 60 | Viewport details | **PARTIAL_RUNTIME** | Source prevents global horizontal overflow and uses responsive constraints. Visual verification at every requested width requires a browser/runtime QA pass. |
| 61 | iPhone/Android safe area | **PASS** | env(safe-area-inset-top/bottom) used in mobile header/nav/content. |
| 62 | Colour wheel performance | **PASS** | UI preview updates immediately; physical RGB update is debounced by 220ms; pointer capture/touch-none prevents page scrolling and API flooding during wheel movement. |
| 63 | Brightness performance | **PASS** | Immediate UI + 220ms debounced backend call; phone and desktop use the same real brightness service. |
| 64 | Polling | **PATCHED** | Admin polling skips hidden tabs and pending writes and guards in-flight requests; user polling also skips hidden/write-in-flight periods. |
| 65 | Login/auth security | **PASS** | Cookie credentials, CSRF header support, protected routes and centralized API client remain; no token migration to unsafe storage was added. |
| 66 | Component architecture | **PATCHED** | Shared ColourWheel, compact AdminBollardCard and AdminManagementDrawer components added; existing services/types reused. |
| 67 | No duplicate business logic | **PATCHED** | HSV/RGB wheel logic moved to one shared component; API/normalization remain centralized. |
| 68 | TypeScript strict | **PASS** | Strict configs retained; static scan finds no explicit any in src. |
| 69 | No fake device data | **PATCHED** | Runtime device cards/selectors contain no hard-coded BLD/RPI/location dataset. They render only backend-returned Bollards; ordinal names such as `Bollard 1` are presentation labels, not fake devices. |
| 70 | Icons | **PASS** | Lucide React remains the sole icon library. |
| 71 | User mobile information priority | **PASS** | Selected Bollard/online/power/colour/brightness/controls appear before billing details. |
| 72 | Admin information priority | **PASS** | Fleet summary, health, identity, Light, Gemini, subscription and Manage are primary. |
| 73 | Monitoring vs editing | **PATCHED** | Default admin = monitoring + quick toggles; advanced editing = drawer. |
| 74 | Light UI product feel | **PATCHED** | Phone Light is now a focused product screen: one circular RGB wheel with power in the centre, selected colour, brightness and quick colours; advanced form editing is not exposed there. |
| 75 | Mobile application feel | **PASS** | Fixed nav, sticky header, safe areas, full-height, touch-first controls and compact feedback are present. |
| 76 | Optional light visual effect | **PASS** | Selected colour influences only restrained local glow/preview areas. |
| 77 | Dark mode | **PASS** | No dark-mode complexity added; premium light mode remains primary. |
| 78 | Functionality availability | **PARTIAL_BACKEND** | Frontend retains login/logout, selection, power, RGB, brightness, status, Gemini, overview and admin controls. Final Gemini/subscription persistence depends on Django accepting the represented fields. |
| 79 | Remove clutter, not functionality | **PATCHED** | Advanced admin fields moved into Manage drawer rather than removed. |
| 80 | File patching rule | **PASS** | Changes are limited to UI/service/test files needed for checklist compliance and the OFF fix. |
| 81 | No backend breakage / verification commands | **PARTIAL_ENV** | 48 TS/TSX files parse with 0 syntax diagnostics. typecheck script was corrected to compile app+node configs. Full npm test/build could not run here because dependency installation is unavailable/incomplete in this execution environment. |
| 82 | User responsiveness tests | **PARTIAL_RUNTIME** | Desktop/mobile structures and controls are present statically; real browser widths + Django/Raspberry Pi ON/OFF/RGB/brightness require runtime QA. |
| 83 | Admin responsiveness tests | **PARTIAL_RUNTIME** | Responsive card grid and mobile/desktop drawer are implemented; live save/rollback/hardware behavior requires backend runtime. |
| 84 | Final visual target - user mobile | **PATCHED** | Phone hierarchy now closely follows the supplied first screenshot and written target: compact branded device header, Colour Studio hero, centre Power + circular RGB wheel, selected colour, brightness, Quick Colours and fixed dark Light/Gemini/Overview navigation. |
| 85 | Final visual target - admin | **PATCHED** | KPI strip, search/filter, compact Bollard cards with Light/Gemini/subscription/Manage and responsive grid implemented. |
| 86 | Quality bar | **PATCHED** | Information architecture and interaction model were changed, not merely colours/radius. |
| 87 | Important things not to do | **PASS** | No Next.js, fake API/telemetry, numeric Bollard IDs, auth weakening, raw duplicate fetch clients or request-flood loops introduced. |
| 88 | Implementation order | **PASS** | Audit → shared design/control fixes → mobile → desktop → admin → static QA → packaging. |
| 89 | Code delivery requirement | **PASS** | Changed code is complete in the ZIP; no placeholder 'existing code here' sections were introduced. |
| 90 | Final result | **PARTIAL_RUNTIME** | Source-level target is substantially satisfied; final 'technically reliable' sign-off still requires live Django + Raspberry Pi + browser viewport execution. |


## Phone / desktop redesign completed in this revision

- `src/components/user/MobileUserPortal.tsx` is the dedicated `<768px` user application. It no longer reuses desktop light forms.
- `src/components/user/ColourWheel.tsx` provides the reusable circular HSV/RGB wheel and supports a real Power control in its centre.
- `src/pages/UserPage.tsx` contains a distinct desktop light workspace modelled on the supplied desktop reference while preserving the circular-wheel requirement from the specification.
- `src/components/bollard/BollardSelector.tsx`, admin cards and the admin drawer use backend data only and present assigned devices as Bollard 1, Bollard 2, etc. without changing the real BLD ID used by APIs.
- `src/pages/AdminPage.tsx` keeps the mobile admin default as compact monitoring cards; advanced editing appears only after Manage opens the full-screen sheet.
- No frontend dummy Bollard dataset was added. If Django returns one assigned device, the UI shows one `Bollard 1`; if Django returns more, the user can select among those real assignments.


## Critical Light OFF fix

The supplied ZIP could fail to turn the physical light OFF because `updateLight()` awaited desired-state persistence before calling the physical bulb endpoint. If persistence failed, `/api/device/bulb/off/` was never called.

This revision changes the flow to:

1. send `POST /api/device/bulb/off/` (or `/on/`) and desired-state persistence without allowing persistence failure to block the hardware call;
2. preserve the existing Bollard persistence payload (`light_on`) rather than inventing a new contract;
3. read `/api/device/bulb/status/`;
4. if the physical state still disagrees, retry the idempotent ON/OFF command once after a short settle delay;
5. fail visibly if the physical status still disagrees;
6. read the Bollard back from Django and verify the persisted desired state.

Regression tests were added for:
- `setBulbPower(false)` -> `/device/bulb/off/`;
- persistence failure does not prevent the physical OFF command from being attempted.

## Static verification completed here

- TS/TSX parser: **48 files, 0 syntax diagnostics**.
- Direct `fetch()` calls outside `src/services/apiClient.ts`: **0**.
- Explicit `any` in `src/**/*.ts(x)`: **0**.
- Dedicated broken `/bollards/<id>/subscription/` frontend route: **removed**.
- Human-readable Bollard IDs remain the command identifier.
- Physical bulb OFF route remains `/device/bulb/off/`; status normalization now also accepts common uppercase `ON` / `OFF` state strings before confirmation/retry logic.
- `npm run typecheck` script now explicitly compiles `tsconfig.app.json` and `tsconfig.node.json`.

## Validation blocked in this environment

A clean `npm ci` could not complete in this execution environment, leaving package directories without installed package contents. Therefore:
- `npm run test`: not claimed as executed successfully here;
- `npm run build`: not claimed as executed successfully here;
- live Django/Raspberry Pi device behavior: not available from this environment;
- pixel-level viewport QA at 320/360/375/390/412/430/768/1024/1280/1440/1920: requires a real browser run.

On the target machine, run:

```bash
npm ci
npm run typecheck
npm run test
npm run build
npm run dev
```

Then verify the browser Network panel for an OFF action includes:

```text
POST /api/device/bulb/off/
GET  /api/device/bulb/status/
```

and that the status response reports the light OFF.
