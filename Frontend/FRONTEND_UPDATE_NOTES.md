# Frontend update notes

## Bollard command identifier correction

The Django light command view resolves the URL value with:

```python
Bollard.objects.get(bollard_id=bollard_id)
```

Therefore all command URLs must use the human-readable `bollard_id` returned by the list API, such as `BLD-002`, and must not use the numeric database primary key such as `2`.

The frontend now sends:

```text
POST /api/bollards/BLD-002/light/
```

instead of:

```text
POST /api/bollards/2/light/
```

The same identifier rule is used for Gemini, subscription, and admin detail update URLs. The numeric primary key remains available as `backendId` for reference only.

After a write, the frontend reloads `/api/bollards/` and only updates the interface when the backend-confirmed values match the requested values.
