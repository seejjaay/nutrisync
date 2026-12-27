-- Tube and IV feeding, intake and output, vital signs, consultations and passed-on questions.
-- Only adds to what is there.

create table public.feed_orders (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  route text not null check (route in ('tube', 'iv')),
  product text not null check (char_length(product) between 1 and 120),
  amount_ml int not null check (amount_ml between 1 and 5000),
  rate text not null default '' check (char_length(rate) <= 60),
  times text[] not null check (cardinality(times) between 1 and 12),
  note text not null default '' check (char_length(note) <= 200),
  ordered_by_name text not null,
  created_at timestamptz not null default now(),
  stopped_at timestamptz,
  stopped_by_name text,
  unique (id, clinic_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade
);
create index feed_orders_patient on public.feed_orders (clinic_id, patient_id) where stopped_at is null;

-- Entries are never edited. A mistake is struck out with a reason and stays.
create table public.fluids (
  id bigint generated always as identity primary key,
  clinic_id uuid not null,
  patient_id uuid not null,
  direction text not null check (direction in ('in', 'out')),
  category text not null check (char_length(category) between 1 and 20),
  amount_ml int not null check (amount_ml between 0 and 5000),
  at timestamptz not null default now(),
  feed_order_id uuid,
  due_date date,
  due_time text,
  recorded_by_name text not null,
  struck_at timestamptz,
  struck_by_name text,
  struck_reason text check (char_length(struck_reason) <= 200),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade,
  foreign key (feed_order_id, clinic_id) references public.feed_orders (id, clinic_id) on delete cascade
);
create index fluids_patient on public.fluids (clinic_id, patient_id, at desc);
-- A scheduled feed counts as intake once.
create unique index fluids_feed_once on public.fluids (feed_order_id, due_date, due_time) where feed_order_id is not null and struck_at is null;

create table public.vitals (
  id bigint generated always as identity primary key,
  clinic_id uuid not null,
  patient_id uuid not null,
  at timestamptz not null default now(),
  readings jsonb not null,
  -- Which limits this reading crossed, as they stood when it was recorded.
  breaches jsonb not null default '[]',
  recorded_by_name text not null,
  seen_at timestamptz,
  seen_by_name text,
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade
);
create index vitals_patient on public.vitals (clinic_id, patient_id, at desc);

-- Limits and how often to check, typed by the care team for each patient. The app has none of its own.
create table public.vital_plans (
  patient_id uuid primary key,
  clinic_id uuid not null,
  limits jsonb not null default '{}',
  every_minutes int check (every_minutes between 15 and 1440),
  set_by_name text not null,
  updated_at timestamptz not null default now(),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade
);

create table public.consultations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  requested_by uuid not null,
  requested_by_name text not null,
  topic text not null check (char_length(topic) between 1 and 80),
  question text not null check (char_length(question) between 1 and 800),
  status text not null default 'requested' check (status in ('requested', 'answered', 'offered', 'booked', 'closed')),
  dietitian_id uuid,
  dietitian_name text,
  reply text check (char_length(reply) <= 1000),
  times timestamptz[] not null default '{}' check (cardinality(times) <= 3),
  meeting_url text check (char_length(meeting_url) <= 300),
  chosen timestamptz,
  created_at timestamptz not null default now(),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade,
  foreign key (requested_by, clinic_id) references public.accounts (id, clinic_id) on delete cascade
);
create index consultations_clinic on public.consultations (clinic_id, status);

-- A chat question a nurse passes to the right doctor or dietitian.
create table public.escalations (
  id bigint generated always as identity primary key,
  clinic_id uuid not null,
  patient_id uuid not null,
  message_id bigint not null references public.messages on delete cascade,
  to_id uuid not null,
  to_name text not null,
  by_name text not null,
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  unique (message_id, to_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade,
  foreign key (to_id, clinic_id) references public.accounts (id, clinic_id) on delete cascade
);
create index escalations_to on public.escalations (to_id) where answered_at is null;

alter table public.feed_orders enable row level security;
alter table public.fluids enable row level security;
alter table public.vitals enable row level security;
alter table public.vital_plans enable row level security;
alter table public.consultations enable row level security;
alter table public.escalations enable row level security;
revoke all on public.feed_orders, public.fluids, public.vitals, public.vital_plans, public.consultations, public.escalations from anon, authenticated;
grant select, insert, update, delete on public.feed_orders, public.fluids, public.vitals, public.vital_plans, public.consultations, public.escalations to service_role;
