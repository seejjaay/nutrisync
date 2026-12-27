-- One working draft per patient, and every published version kept unchanged.
create table public.routine_drafts (
  patient_id uuid primary key,
  clinic_id uuid not null,
  content jsonb not null,
  revision int not null default 1,
  updated_by uuid,
  updated_by_name text not null default '',
  updated_at timestamptz not null default now(),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade
);

create table public.routine_versions (
  id bigint generated always as identity primary key,
  patient_id uuid not null,
  clinic_id uuid not null,
  version int not null,
  content jsonb not null,
  published_by uuid,
  published_by_name text not null default '',
  published_at timestamptz not null default now(),
  unique (patient_id, version),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade
);

-- What was done. Each entry keeps a copy of what was due, so later edits never rewrite the past.
create table public.logs (
  id bigint generated always as identity primary key,
  patient_id uuid not null,
  clinic_id uuid not null,
  item_id uuid not null,
  due_date date not null,
  due_time text not null,
  status text not null check (status in ('done')),
  snapshot jsonb not null,
  marked_by uuid,
  marked_by_name text not null default '',
  marked_at timestamptz not null default now(),
  unique (patient_id, item_id, due_date, due_time),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade
);
create index logs_day on public.logs (patient_id, due_date);

-- Saves the draft only if nobody else has saved since p_revision (0 means there was no draft),
-- and publishes it in the same step when asked. Returns null when someone else got there first.
create function public.save_routine(
  p_patient uuid, p_clinic uuid, p_revision int, p_content jsonb, p_by uuid, p_by_name text, p_publish boolean
) returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  v_revision int;
  v_version int;
begin
  if p_revision = 0 then
    insert into routine_drafts (patient_id, clinic_id, content, updated_by, updated_by_name)
      values (p_patient, p_clinic, p_content, p_by, p_by_name)
      on conflict (patient_id) do nothing
      returning revision into v_revision;
  else
    update routine_drafts
      set content = p_content, revision = revision + 1, updated_by = p_by, updated_by_name = p_by_name, updated_at = now()
      where patient_id = p_patient and clinic_id = p_clinic and revision = p_revision
      returning revision into v_revision;
  end if;
  if v_revision is null then
    return null;
  end if;
  if p_publish then
    select coalesce(max(version), 0) + 1 into v_version from routine_versions where patient_id = p_patient;
    insert into routine_versions (patient_id, clinic_id, version, content, published_by, published_by_name)
      values (p_patient, p_clinic, v_version, p_content, p_by, p_by_name);
  end if;
  return jsonb_build_object('revision', v_revision, 'version', v_version);
end;
$$;

alter table public.routine_drafts enable row level security;
alter table public.routine_versions enable row level security;
alter table public.logs enable row level security;

revoke all on public.routine_drafts, public.routine_versions, public.logs from anon, authenticated;
grant select, insert, update, delete on public.routine_drafts, public.routine_versions, public.logs to service_role;
revoke execute on function public.save_routine (uuid, uuid, int, jsonb, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.save_routine (uuid, uuid, int, jsonb, uuid, text, boolean) to service_role;
