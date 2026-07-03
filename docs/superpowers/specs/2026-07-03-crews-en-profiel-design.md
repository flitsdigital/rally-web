# Crews + Profiel — design & build plan (2026-07-03)

Bring the Flutter app's **crews** (groups) and **profiel/auto's** into the Next.js webapp.
Same Supabase backend (`ziqjcfqiihexouccohqi`), RLS enforces rights. Briefs are the spec;
this doc only records the delta decisions + phase checklist.

## Decisions (beyond the briefs)

- **Client components, not server components.** Auth is anon + localStorage (browser-only);
  there is no SSR/cookie session. All new pages are `"use client"`, using the existing
  `lib/supabase.ts` singleton. (The brief's "server component" wording can't work here.)
- **Nav:** new `components/AppNav.tsx` — Planner (`/`) · Crews (`/crews`) · Profiel (`/profiel`),
  active tab lime, avatar chip right. Added to new pages + existing dashboard. Planner logic untouched.
- **Data layer:** Supabase calls inline per page (matches dashboard). No abstraction.
- **Live "rijden nu":** poll `live_positions` count, 60s cutoff, ~25s interval. Not realtime.
- **Gaps stubbed:** Chat/Stats quick-actions → "binnenkort" (no backend). "Start rit" → stub target.
- **Schema not introspectable via anon** (OpenAPI locked to service_role). Building against
  documented schema below; catch drift on first run.

## Schema (authoritative = shipped Flutter model)

- `groups`: id, name, owner_id, join_code, description, color(hex), avatar_url
- `memberships`: group_id, user_id, display_name, role('owner'|'member'), color(hex)
- `live_positions`: group_id, user_id, updated_at, lat, lng, heading, speed
- `routes`: id, group_id, name, status('draft'|'active'), waypoints(jsonb), created_by, created_at
- `cars`: id, user_id, make, model, variant, hp(int), plate, photos(text[]), created_at — owner-only RLS
- auth `user_metadata`: display_name, color, avatar_url, tts(bool)
- RPCs: `create_group(p_name,p_display_name)`, `join_group_by_code(p_code,p_display_name)`,
  `transfer_ownership(p_group,p_user)`, `remove_member(p_group,p_user)`, `refresh_join_code(p_group)`
- Storage bucket `media` (public): `{uid}/avatar.jpg` · `{owner}/groups/{gid}.jpg` · `{uid}/cars/{cid}/{ts}.jpg`

## Auth-gate

Create-group and add-car need a real account. Anon user = `user.is_anonymous`. Gate offers:
upgrade-in-place (`updateUser({email,password})`, keeps uid+data) **or** sign in. Shared component.

## Phases (checklist)

**Phase 0 — foundations**
- [ ] `lib/types.ts`: add `Membership`, `LivePosition`, `Car`; extend `Group` (+description/color/avatar_url); `PALETTE`
- [ ] `components/Avatar.tsx` — photo OR color-circle+initial
- [ ] `components/ColorPicker.tsx` — palette + check
- [ ] `components/AppNav.tsx` — 3 tabs + avatar chip
- [ ] `components/AuthGate.tsx` — anon→account upgrade / sign in dialog + `useMe()`

**Phase 1 — Crews**
- [ ] `/crews` — member-crew grid (color/photo, ledenaantal, live badge)
- [ ] `/crews/[id]` — hub (header + code + Start rit + quick-action grid + members)
- [ ] `/crews/[id]/beheren` — owner edit + invite (reuse ShareDialog/QR) + roles + danger zone

**Phase 2 — Profiel**
- [ ] `/profiel` — avatar upload, name+counter, color palette, uitloggen, "Mijn auto's"
- [ ] `/profiel/auto/[id]` — photo-gallery hero + specs + save/delete

Verify each phase by running the dev server against the live DB (preview tools).
