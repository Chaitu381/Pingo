# Backend contract alignment

The frontend keeps both bollard identifiers distinct:

- `bollard_id` is the human-readable command identifier used by the Django command routes (for example `BLD-001`).
- `id`/`pk` is retained separately as `backendId` for database-reference purposes.

The project-provided frontend notes state that the Django command view resolves the route value with `Bollard.objects.get(bollard_id=bollard_id)`, therefore command URLs use `bollard_id`.

## Light command

```text
POST /api/bollards/BLD-001/light/
```

```json
{
  "light_on": true
}
```

Do not send `desired_rgb` to the light endpoint.

## Colour command

```text
POST /api/bollards/BLD-001/color/
```

```json
{
  "rgb": "#FF0000"
}
```

After each write, the frontend reloads the authoritative bollard data and also performs the physical bulb operation/read-back where applicable.

Gemini and subscription fields still require matching Django routes/serialized fields; backend source is required for full verification.


## 2026-08-13 Light OFF reliability patch

The existing Bollard persistence payload remains unchanged (`light_on` and `rgb`).

The frontend no longer waits for Bollard persistence to finish before attempting the physical command. An OFF action now attempts:

```text
POST /api/bollards/BLD-001/light/   {"light_on": false}
POST /api/device/bulb/off/
GET  /api/device/bulb/status/
```

The persistence request and physical OFF command are allowed to proceed independently. If the physical status still reports ON, the OFF command is retried once after a short settle delay and status is read again. This prevents a persistence error from silently preventing the real lamp from receiving OFF.
