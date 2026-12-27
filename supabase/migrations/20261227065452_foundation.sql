-- NutriSync foundation: clinics, people, sign-in.
-- The browser never talks to the database. Every table has row-level security with no policies,
-- so only the server's secret key can read or write.

create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('real', 'demo')),
  name text not null check (char_length(name) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (id, kind)
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  kind text not null,
  role text not null check (role in ('doctor', 'nurse', 'patient', 'caregiver')),
  name text not null check (char_length(name) between 1 and 120),
  email text check (email = lower(email) and char_length(email) <= 254),
  password_hash text,
  persona text, -- demo clinics only: which sample person this is
  created_at timestamptz not null default now(),
  -- An account's kind can never differ from its clinic's.
  foreign key (clinic_id, kind) references public.clinics (id, kind) on delete cascade,
  unique (id, clinic_id)
);
create unique index accounts_real_email on public.accounts (email) where kind = 'real';
create index accounts_clinic on public.accounts (clinic_id);

create table public.patients (
  id uuid primary key, -- the patient's own account
  clinic_id uuid not null,
  birth_date date not null check (birth_date > date '1900-01-01'),
  food_allergies text[] not null default '{}',
  medicine_allergies text not null default '' check (char_length(medicine_allergies) <= 500),
  created_at timestamptz not null default now(),
  foreign key (id, clinic_id) references public.accounts (id, clinic_id) on delete cascade,
  unique (id, clinic_id)
);

-- Both sides carry clinic_id, so a link can never join two clinics.
create table public.care_team (
  patient_id uuid not null,
  staff_id uuid not null,
  clinic_id uuid not null,
  primary key (patient_id, staff_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade,
  foreign key (staff_id, clinic_id) references public.accounts (id, clinic_id) on delete cascade
);
create index care_team_staff on public.care_team (staff_id);

create table public.caregivers (
  patient_id uuid not null,
  caregiver_id uuid not null,
  clinic_id uuid not null,
  relation text not null check (char_length(relation) between 1 and 40),
  primary key (patient_id, caregiver_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade,
  foreign key (caregiver_id, clinic_id) references public.accounts (id, clinic_id) on delete cascade
);
create index caregivers_caregiver on public.caregivers (caregiver_id);

create table public.sessions (
  token_hash text primary key,
  account_id uuid not null references public.accounts on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_account on public.sessions (account_id);

-- One table for first-time invites and password resets.
create table public.invites (
  token_hash text primary key,
  account_id uuid not null references public.accounts on delete cascade,
  created_by uuid,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index invites_account on public.invites (account_id);

create table public.login_attempts (
  key text primary key,
  count int not null,
  window_start timestamptz not null default now()
);

create table public.audit (
  id bigint generated always as identity primary key,
  clinic_id uuid not null references public.clinics on delete cascade,
  actor_id uuid,
  patient_id uuid,
  action text not null,
  detail text not null default '',
  at timestamptz not null default now()
);
create index audit_patient on public.audit (clinic_id, patient_id, at desc);

-- Counts a sign-in attempt and returns how many there have been in the current window.
-- Counting happens before the password is checked, so parallel guesses cannot slip past.
create function public.record_login_attempt(p_key text, p_window_minutes int)
returns int language sql security invoker set search_path = public as $$
  insert into login_attempts as a (key, count, window_start) values (p_key, 1, now())
  on conflict (key) do update set
    count = case when a.window_start < now() - make_interval(mins => p_window_minutes) then 1 else a.count + 1 end,
    window_start = case when a.window_start < now() - make_interval(mins => p_window_minutes) then now() else a.window_start end
  returning count;
$$;

-- Uses an invite once: sets the password, and ends every earlier session and link for the account.
create function public.accept_invite(p_token_hash text, p_password_hash text)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_account uuid;
begin
  update invites set used_at = now()
    where token_hash = p_token_hash and used_at is null and expires_at > now()
    returning account_id into v_account;
  if v_account is null then
    return null;
  end if;
  update accounts set password_hash = p_password_hash where id = v_account;
  delete from sessions where account_id = v_account;
  update invites set used_at = now() where account_id = v_account and used_at is null;
  return v_account;
end;
$$;

alter table public.clinics enable row level security;
alter table public.accounts enable row level security;
alter table public.patients enable row level security;
alter table public.care_team enable row level security;
alter table public.caregivers enable row level security;
alter table public.sessions enable row level security;
alter table public.invites enable row level security;
alter table public.login_attempts enable row level security;
alter table public.audit enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
