-- One doctor sends a patient to another doctor of the clinic.
-- requested > offered (times) > booked (family picked) > seen > noted, or cancelled.
create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  from_id uuid not null,
  from_name text not null,
  to_id uuid not null,
  to_name text not null,
  reason text not null check (char_length(reason) between 1 and 600),
  status text not null default 'requested' check (status in ('requested', 'offered', 'booked', 'seen', 'noted', 'cancelled')),
  times timestamptz[] not null default '{}' check (cardinality(times) <= 3),
  chosen timestamptz,
  chosen_by_name text,
  -- What the new doctor may see: a copy of exactly what the family was shown when they picked a time.
  shared jsonb,
  note text check (char_length(note) <= 1000),
  note_at timestamptz,
  note_seen_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade,
  foreign key (from_id, clinic_id) references public.accounts (id, clinic_id) on delete cascade,
  foreign key (to_id, clinic_id) references public.accounts (id, clinic_id) on delete cascade
);
create index referrals_patient on public.referrals (clinic_id, patient_id);
create index referrals_to on public.referrals (to_id);
-- One open referral at a time between a patient and a doctor.
create unique index referrals_open on public.referrals (patient_id, to_id) where status not in ('noted', 'cancelled');

alter table public.referrals enable row level security;
revoke all on public.referrals from anon, authenticated;
grant select, insert, update, delete on public.referrals to service_role;
