# Rally — route-planner (web)

Google MyMaps voor rally-routes. Een **desktop power-tool** om complete routes te
bouwen: waypoints prikken, de lijn over de mooie wegen slepen, annotaties en
checkpoints hangen, en publiceren naar de groep.

Draait op **dezelfde Supabase-backend en hetzelfde datamodel** als de mobiele app
(`../rally`). Een route die je hier bouwt ís de route die de groep in de app rijdt.
Dunne client boven Supabase — geen eigen backend, RLS bewaakt de rechten.

**Stack:** Next.js (App Router) · Mapbox GL JS + Directions API · Supabase JS + Auth.

---

## Snel starten

```bash
npm install
npm run dev            # http://localhost:3000
```

`.env.local` staat al ingevuld (zelfde project als de app — anon key + public
Mapbox-token, allebei client-side veilig achter RLS/URL-restrictie).

### Eén DB-stap: annotatie-tabel

Waypoints/routes werken meteen (bestaande app-tabellen). Voor het **bewaren** van
annotatie-pins moet je één migratie draaien — de app-DB heeft die tabel nog niet:

1. Supabase dashboard → **SQL Editor**.
2. Plak de inhoud van [`supabase/migrations/0006_route_annotations.sql`](supabase/migrations/0006_route_annotations.sql) en **Run**.

Non-destructief (alleen een nieuwe tabel + RLS). Tot je 'm draait kun je annotaties
wél plaatsen, maar worden ze niet opgeslagen — de editor zegt dat er ook bij.

---

## De koppeling met de app (het hart)

**Auth = anoniem, net als de app.** De mobiele app logt anoniem in; dat doet deze
web-app ook. Je identiteit leeft in de browser (localStorage). Groepen die je op web
maakt, zijn van díé identiteit.

Een anoniem app-account is aan het toestel gebonden — je kunt daar op web niet "op
inloggen". De koppeling loopt daarom andersom, en dat werkt volledig:

1. **Web:** maak een groep → je krijgt een **join-code**.
2. **App:** join met die code (de groep verschijnt in de crew-lijst).
3. **Web:** bouw de route, sleep een punt, klik **Publiceer**.
4. **App:** de route staat rijklaar — Realtime duwt 'm door.

Zo bewijst één punt dat je op web versleept zich in de app. (Later: anoniem
app-account koppelen aan e-mail → dan deelt web/app letterlijk hetzelfde account.
Vergt een kleine app-aanpassing, bewust nu niet gebouwd.)

---

## Wat er werkt (MVP)

- **Kaart-canvas** (dark + lime, gespiegeld van de app-stijl).
- **Waypoints prikken** — klik op de kaart; Mapbox Directions tekent de rijlijn.
- **Slepen om te herrouten** — sleep een punt, of pak de lijn beet en trek 'm over
  de weg die jij wil (nieuw punt wordt tussen de juiste buren ingevoegd).
- **Zijpaneel** — puntenlijst, versleepbaar te herordenen, per stuk type/naam/notitie,
  gekoppeld aan de kaart (hover/selectie licht op in beide).
- **Annotatie-pins** — uitzicht / tankstop / waarschuwing / checkpoint / overig, los
  van de routelijn.
- **Draft → Publiceer** naar de groep (status `active`).
- **GPX/KML** importeren (als startpunt) en exporteren (GPX in exact het app-formaat).
- **Autosave** (debounced) + **undo/redo** + sneltoetsen.

### Sneltoetsen
`⌘/Ctrl+Z` ongedaan · `⌘/Ctrl+⇧+Z` opnieuw · `⌘/Ctrl+S` nu opslaan ·
`Delete`/`Backspace` geselecteerd punt/pin verwijderen.

---

## Deploy (Vercel)

Import het project op Vercel, zet dezelfde drie env-vars
(`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`NEXT_PUBLIC_MAPBOX_TOKEN`) en deploy. Restrict de Mapbox-token op je Vercel-domein.

---

## Bewust niet nu (out of scope)

Realtime co-editing · mobiel-responsive optimalisatie · eigen accountsysteem ·
custom basemap / route-templates / etappe-lagen. Zie de projectbrief §7.

## Structuur

```
app/
  page.tsx              # dashboard: auth, groepen (owner), routes, join-code, publiceren
  r/[routeId]/page.tsx  # laadt route + groep + annotaties → <Editor>
components/
  Editor.tsx            # state + historie + autosave + zijpaneel + sneltoetsen
  RouteMap.tsx          # Mapbox: markers, route-lijn, klik-toevoegen, sleep-herrouten
lib/
  supabase.ts  types.ts  directions.ts  gpx.ts  useHistory.ts
supabase/migrations/
  0006_route_annotations.sql   # de enige nieuwe tabel — draai 'm één keer
```
# rally-web
