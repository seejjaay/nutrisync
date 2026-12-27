-- When the patient first reached any ward this stay. Meals before it were never the hospital's.
alter table public.admissions add column first_arrived_at timestamptz;

-- What the kitchen and nurses have done about one meal on one day.
-- Each step keeps a fingerprint of the ticket it was done against; if the ticket changes, the step no longer counts.
create table public.meal_steps (
  id bigint generated always as identity primary key,
  clinic_id uuid not null,
  patient_id uuid not null,
  item_id uuid not null,
  due_date date not null,
  label text not null,
  ready_print text,
  ready_by_name text,
  checked_print text,
  checked_by_name text,
  not_eaten_reason text check (char_length(not_eaten_reason) <= 200),
  not_eaten_by_name text,
  not_eaten_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (patient_id, item_id, due_date),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade
);
create index meal_steps_day on public.meal_steps (clinic_id, due_date);

-- A meal with a problem. It can't be prepared or served until clinical staff release it.
create table public.meal_holds (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  item_id uuid not null,
  due_date date not null,
  label text not null,
  kind text not null check (kind in ('wrong', 'unavailable', 'condition', 'other')),
  detail text not null check (char_length(detail) between 1 and 400),
  opened_by_name text not null,
  opened_by_role text not null,
  opened_at timestamptz not null default now(),
  released_by_name text,
  released_at timestamptz,
  unique (id, clinic_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade
);
create unique index meal_holds_open on public.meal_holds (patient_id, item_id, due_date) where released_at is null;
create index meal_holds_clinic on public.meal_holds (clinic_id) where released_at is null;

create table public.hold_replies (
  id bigint generated always as identity primary key,
  clinic_id uuid not null,
  hold_id uuid not null,
  sender_name text not null,
  sender_role text not null,
  body text not null check (char_length(body) between 1 and 400),
  created_at timestamptz not null default now(),
  foreign key (hold_id, clinic_id) references public.meal_holds (id, clinic_id) on delete cascade
);
create index hold_replies_hold on public.hold_replies (hold_id, created_at);

alter table public.meal_steps enable row level security;
alter table public.meal_holds enable row level security;
alter table public.hold_replies enable row level security;
revoke all on public.meal_steps, public.meal_holds, public.hold_replies from anon, authenticated;
grant select, insert, update, delete on public.meal_steps, public.meal_holds, public.hold_replies to service_role;
