-- Laboratory results, copied in by the care team. Only adds to what is there.
-- The app keeps them as written: it holds no reference ranges and draws no conclusions.

create table public.lab_results (
  id bigint generated always as identity primary key,
  clinic_id uuid not null,
  patient_id uuid not null,
  test text not null check (char_length(test) between 1 and 80),
  result text not null check (char_length(result) between 1 and 60),
  unit text not null default '' check (char_length(unit) <= 20),
  note text not null default '' check (char_length(note) <= 200),
  taken_on date not null,
  recorded_by_name text not null,
  created_at timestamptz not null default now(),
  struck_at timestamptz,
  struck_by_name text,
  struck_reason text check (char_length(struck_reason) <= 200),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade
);
create index lab_results_patient on public.lab_results (clinic_id, patient_id, taken_on desc);

alter table public.lab_results enable row level security;
revoke all on public.lab_results from anon, authenticated;
grant select, insert, update, delete on public.lab_results to service_role;
