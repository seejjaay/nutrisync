-- Chat messages. A thread's key says who is in it; the server works out who may open it
-- from the care links each time.
create table public.messages (
  id bigint generated always as identity primary key,
  clinic_id uuid not null,
  patient_id uuid not null,
  thread text not null check (char_length(thread) <= 120),
  sender_id uuid not null,
  sender_name text not null,
  sender_role text not null,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade,
  foreign key (sender_id, clinic_id) references public.accounts (id, clinic_id) on delete cascade
);
create index messages_thread on public.messages (clinic_id, thread, created_at desc);

create table public.message_reads (
  account_id uuid not null references public.accounts on delete cascade,
  thread text not null,
  read_at timestamptz not null default now(),
  primary key (account_id, thread)
);

alter table public.messages enable row level security;
alter table public.message_reads enable row level security;
revoke all on public.messages, public.message_reads from anon, authenticated;
grant select, insert, update, delete on public.messages, public.message_reads to service_role;
