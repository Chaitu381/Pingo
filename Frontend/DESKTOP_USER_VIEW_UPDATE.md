# Desktop User View Update

Updated files:

- `src/pages/UserPage.tsx`
- `src/components/user/MobileUserPortal.tsx` (removed one unused helper that blocked TypeScript build)

## Desktop user portal

- Premium responsive desktop dashboard
- Bollard selector
- Dashboard and Overview views
- Online/offline, desired/reported light, RGB and device status
- Light toggle and colour controls
- Preset colours, reset and save
- Manual refresh
- Device details, Gemini access and subscription usage
- Existing API polling and update functions preserved

## Mobile user portal

The existing mobile portal and bottom navigation are preserved.

## Verification

Production build completed successfully with:

```bash
npm run build
```
