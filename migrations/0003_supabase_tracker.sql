-- Roadlog Supabase schema. Apply once in the Supabase SQL editor or with the CLI.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Driver' check (char_length(display_name) between 1 and 50),
  role text not null default 'driver' check (role in ('driver','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,display_name) values(new.id,left(coalesce(nullif(new.raw_user_meta_data->>'display_name',''),'Driver'),50)) on conflict(id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.profiles(id) on delete cascade,
  origin text not null check(char_length(origin) between 1 and 100),
  destination text not null check(char_length(destination) between 1 and 100),
  cargo_name text check(char_length(cargo_name) <= 120),
  truck_name text check(char_length(truck_name) <= 100),
  distance_km numeric(10,2) not null check(distance_km > 0 and distance_km <= 10000),
  income numeric(12,2) not null default 0 check(income >= 0),
  fuel_cost numeric(12,2) not null default 0 check(fuel_cost >= 0),
  toll_cost numeric(12,2) not null default 0 check(toll_cost >= 0),
  ferry_cost numeric(12,2) not null default 0 check(ferry_cost >= 0),
  repair_cost numeric(12,2) not null default 0 check(repair_cost >= 0),
  started_at timestamptz not null default now(),
  notes text check(char_length(notes) <= 1000),
  evidence_path text,
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  review_note text check(char_length(review_note) <= 500),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists trips_driver_created_idx on public.trips(driver_id,created_at desc);
create index if not exists trips_status_created_idx on public.trips(status,created_at);

create table if not exists public.trucks (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.profiles(id) on delete cascade,
  truck_name text not null check(char_length(truck_name) between 1 and 100),
  brand text check(char_length(brand) <= 60), model text check(char_length(model) <= 60), plate_number text check(char_length(plate_number) <= 20),
  created_at timestamptz not null default now()
);
create index if not exists trucks_driver_idx on public.trucks(driver_id);

create table if not exists public.telemetry_events (
  id bigint generated always as identity primary key,
  driver_id uuid not null references public.profiles(id) on delete cascade,
  received_at timestamptz not null default now(),
  game text not null default 'ETS2' check(game in ('ETS2','ATS')),
  speed_kmh numeric(7,2) check(speed_kmh between 0 and 300),
  truck_name text check(char_length(truck_name) <= 100),
  job_source text check(char_length(job_source) <= 100),
  job_destination text check(char_length(job_destination) <= 100),
  latitude double precision check(latitude between -90 and 90),
  longitude double precision check(longitude between -180 and 180),
  event_payload jsonb not null default '{}'::jsonb
);
create index if not exists telemetry_latest_idx on public.telemetry_events(driver_id,received_at desc);
-- These views intentionally expose only approved aggregate totals / fresh latest coordinates across the fleet.
-- They do not expose trip details or historical telemetry. Keep their selected columns narrowly scoped.
create or replace view public.live_positions as
select distinct on(driver_id) driver_id,latitude,longitude,received_at,truck_name
from public.telemetry_events
where latitude is not null and longitude is not null and received_at > now()-interval '2 minutes'
order by driver_id,received_at desc;

create or replace view public.leaderboard as
select p.id as driver_id,p.display_name,
       coalesce(sum(t.distance_km) filter(where t.status='approved'),0)::numeric(12,2) as approved_distance_km,
       count(t.id) filter(where t.status='approved')::bigint as approved_trips,
       coalesce(sum(t.income) filter(where t.status='approved'),0)::numeric(14,2) as approved_income
from public.profiles p left join public.trips t on t.driver_id=p.id group by p.id,p.display_name;

alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trucks enable row level security;
alter table public.telemetry_events enable row level security;

drop policy if exists "Profiles are visible to authenticated drivers" on public.profiles;
create policy "Profiles are visible to authenticated drivers" on public.profiles for select to authenticated using(true);
drop policy if exists "Drivers update their own profile fields" on public.profiles;
create policy "Drivers update their own profile fields" on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
-- Column-level grants below prevent clients from changing role even though a profile row is editable.

drop policy if exists "Drivers read own trips and admins read all" on public.trips;
create policy "Drivers read own trips and admins read all" on public.trips for select to authenticated using(driver_id=auth.uid() or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin'));
drop policy if exists "Drivers submit pending trips" on public.trips;
create policy "Drivers submit pending trips" on public.trips for insert to authenticated with check(driver_id=auth.uid() and status='pending' and reviewed_by is null and reviewed_at is null);
drop policy if exists "Admins review trips" on public.trips;
create policy "Admins review trips" on public.trips for update to authenticated using(exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')) with check(exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin'));

drop policy if exists "Drivers manage own trucks" on public.trucks;
create policy "Drivers manage own trucks" on public.trucks for all to authenticated using(driver_id=auth.uid()) with check(driver_id=auth.uid());
drop policy if exists "Drivers read own and admins read all telemetry" on public.telemetry_events;
create policy "Drivers read own and admins read all telemetry" on public.telemetry_events for select to authenticated using(driver_id=auth.uid() or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin'));
revoke insert,update,delete on public.telemetry_events from anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('trip-evidence','trip-evidence',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "Drivers upload evidence under their own folder" on storage.objects;
create policy "Drivers upload evidence under their own folder" on storage.objects for insert to authenticated with check(bucket_id='trip-evidence' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Drivers and admins read trip evidence" on storage.objects;
create policy "Drivers and admins read trip evidence" on storage.objects for select to authenticated using(bucket_id='trip-evidence' and ((storage.foldername(name))[1]=auth.uid()::text or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')));

grant select on public.profiles,public.trips,public.trucks,public.telemetry_events,public.leaderboard,public.live_positions to authenticated;
grant insert on public.trips,public.trucks to authenticated;
grant update(display_name) on public.profiles to authenticated;
grant update on public.trips,public.trucks to authenticated;
