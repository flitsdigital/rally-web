-- Rally 0006 — annotatie-punten voor de web route-planner (projectbrief sectie 5).
-- Los van de routelijn: pins met titel/notitie/type die aan de GEPLANDE route hangen.
-- Anders dan group_messages type 'pin' (die zijn vluchtig, onderweg gedropt).
-- Draai deze in de Supabase SQL Editor (zelfde project als de app). Non-destructief.

create table if not exists public.route_annotations (
  id         uuid primary key default gen_random_uuid(),
  route_id   uuid not null references public.routes(id) on delete cascade,
  lat        double precision not null,
  lng        double precision not null,
  type       text not null default 'overig'
             check (type in ('uitzicht','tankstop','waarschuwing','checkpoint','overig')),
  title      text not null default '',
  note       text,
  -- 'order' is een gereserveerd woord in SQL → sort_order.
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists route_annotations_route_idx
  on public.route_annotations (route_id, sort_order);

alter table public.route_annotations enable row level security;

-- Zelfde patroon als routes: leden lezen, owner schrijft — via route → groep.
create policy route_annotations_select on public.route_annotations
  for select using (exists (
    select 1 from public.routes r
    where r.id = route_id and public.is_group_member(r.group_id)
  ));
create policy route_annotations_insert on public.route_annotations
  for insert with check (exists (
    select 1 from public.routes r
    where r.id = route_id and public.is_group_owner(r.group_id)
  ));
create policy route_annotations_update on public.route_annotations
  for update using (exists (
    select 1 from public.routes r
    where r.id = route_id and public.is_group_owner(r.group_id)
  )) with check (exists (
    select 1 from public.routes r
    where r.id = route_id and public.is_group_owner(r.group_id)
  ));
create policy route_annotations_delete on public.route_annotations
  for delete using (exists (
    select 1 from public.routes r
    where r.id = route_id and public.is_group_owner(r.group_id)
  ));

alter publication supabase_realtime add table public.route_annotations;
