# Arcot Smart Bollard — Final Phone/Desktop UI Patch

Date: 2026-08-13

## Phone user experience

The `<768px` user experience is implemented independently in `src/components/user/MobileUserPortal.tsx`.

- Compact Arcot header with device assignment shown as `Bollard 1 — <BLD-ID>`.
- Multiple backend-assigned Bollards remain selectable from the same header.
- Exactly three fixed bottom tabs: **Light**, **Gemini**, **Overview**.
- The Light tab contains only controls that directly affect the light:
  - circular HSV/RGB wheel;
  - ON/OFF button in the centre of the wheel;
  - selected HEX/RGB preview;
  - brightness slider;
  - quick colour swatches.
- No phone-only RGB number form, giant HEX form, Reset button or Save Settings button remains on the Light screen.
- RGB and brightness previews update immediately and hardware calls are debounced by 220 ms.
- The phone shell uses safe-area insets and a fixed dark bottom navigation bar.

## Desktop user experience

`src/pages/UserPage.tsx` keeps a distinct desktop workspace.

- Large **Current Light Colour** preview.
- Quick Colours.
- Circular HSV/RGB colour picker.
- HEX value editing.
- Brightness slider.
- RGB channel sliders.
- Physical light ON/OFF control and backend/device feedback.

## Real device data only

There is no hard-coded runtime Bollard list in the frontend.

- One device returned by Django is displayed as **Bollard 1**.
- Multiple devices returned for the same user are displayed as **Bollard 1**, **Bollard 2**, etc., while the real human-readable `BLD-*` identifier remains the API identifier.
- Admin cards use the same backend Bollard list and ordinal presentation.
- No fake telemetry was added.

## Physical light integration

Existing device endpoints are preserved:

- `POST /api/device/bulb/on/`
- `POST /api/device/bulb/off/`
- `POST /api/device/bulb/rgb/`
- `POST /api/device/bulb/brightness/`
- `GET /api/device/bulb/status/`

Light persistence and physical ON/OFF are independent so a persistence error cannot prevent the hardware OFF command from being attempted. Physical status is read back and one idempotent retry is used if the device still reports the opposite state. Common `ON`/`OFF` uppercase status strings are normalized as well.

Colour-only UI updates no longer carry a potentially stale light state, so dragging/selecting a colour cannot accidentally switch the light back on after an OFF action.

## Admin

- Default admin view remains monitoring + quick actions.
- Each card shows Bollard ordinal, real BLD ID, status, Light, Gemini, subscription and Manage.
- Advanced RGB/subscription editing is only shown after **Manage** is opened.
- On phones, Manage opens as a full-screen management sheet rather than shrinking the desktop drawer.

## Static verification completed

- All TS/TSX files parse successfully with the TypeScript parser.
- No unused imported bindings were found by the static AST scan.
- No direct `fetch()` calls exist outside the shared API client.
- No runtime hard-coded `BLD-001`, `BLD-002`, `RPI-001`, Main Entrance or Parking Entrance dataset exists in `src`.
- The removed `/bollards/<id>/subscription/` request is not used.

## Runtime verification required on the target machine

This execution environment cannot reach the user's Django/Raspberry Pi LAN and cannot download npm dependencies. Run locally:

```bash
npm ci
npm run typecheck
npm run test
npm run build
npm run dev
```

For a Light OFF action, Network should show the physical command path and status read-back, including:

```text
POST /api/device/bulb/off/
GET  /api/device/bulb/status/
```
