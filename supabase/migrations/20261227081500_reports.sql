-- Something on the routine couldn't be had. Each report holds the swap chosen, if any,
-- and is the care team's alert until one of them marks it seen.
create table public.reports (
  id bigint generated always as identity primary key,
  patient_id uuid not null,
  clinic_id uuid not null,
  item_id uuid not null,
  due_date date not null,
  due_time text not null,
  food_id text not null default '', -- the food in a meal that wasn't available; empty for a medicine
  kind text not null check (kind in ('food', 'medicine')),
  wanted text not null,
  swap jsonb,
  created_by uuid,
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  seen_by_name text,
  unique (patient_id, item_id, due_date, due_time, food_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade
);
create index reports_recent on public.reports (clinic_id, patient_id, due_date desc);

alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select, insert, update, delete on public.reports to service_role;
