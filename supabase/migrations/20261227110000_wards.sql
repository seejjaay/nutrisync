-- Hospital wards, two new roles, and where an admitted patient is.
-- Only adds to what is there: the live site keeps working on the same database.

create table public.wards (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (id, clinic_id),
  unique (clinic_id, name)
);

alter table public.accounts drop constraint accounts_role_check;
alter table public.accounts add constraint accounts_role_check
  check (role in ('doctor', 'nurse', 'dietitian', 'kitchen', 'patient', 'caregiver'));

-- The ward whose nurses' station this nurse works at.
alter table public.accounts add column ward_id uuid;
alter table public.accounts add constraint accounts_ward_fkey
  foreign key (ward_id, clinic_id) references public.wards (id, clinic_id) on delete set null (ward_id);
alter table public.accounts add constraint accounts_ward_nurse check (ward_id is null or role = 'nurse');

-- expected > arrived > transferring > arrived > discharged.
-- ward_id is the station responsible now. next_ward_id is where the patient is headed.
-- During a transfer both are set: the old ward stays responsible until the new one confirms.
create table public.admissions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  status text not null default 'expected' check (status in ('expected', 'arrived', 'transferring', 'discharged')),
  ward_id uuid,
  room text check (char_length(room) between 1 and 20),
  next_ward_id uuid,
  next_room text check (char_length(next_room) between 1 and 20),
  admitted_by_name text not null default '',
  confirmed_by_name text,
  arrived_at timestamptz,
  discharged_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade,
  foreign key (ward_id, clinic_id) references public.wards (id, clinic_id) on delete cascade,
  foreign key (next_ward_id, clinic_id) references public.wards (id, clinic_id) on delete cascade,
  constraint admissions_shape check (
    (status = 'expected' and ward_id is null and next_ward_id is not null)
    or (status = 'arrived' and ward_id is not null and next_ward_id is null)
    or (status = 'transferring' and ward_id is not null and next_ward_id is not null)
    or status = 'discharged'
  )
);
create unique index admissions_open on public.admissions (patient_id) where status <> 'discharged';
create index admissions_ward on public.admissions (clinic_id, ward_id) where status <> 'discharged';

alter table public.wards enable row level security;
alter table public.admissions enable row level security;
revoke all on public.wards, public.admissions from anon, authenticated;
grant select, insert, update, delete on public.wards, public.admissions to service_role;
