-- Foods a care team adds beyond the built-in list, such as a hospital's own dishes. Only adds to what is there.
-- Never edited, only taken off the list, so a published plan always means what it meant.

create table public.own_foods (
  id text primary key check (id like 'own-%'),
  clinic_id uuid not null references public.clinics on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  food_group text not null check (food_group in ('Grains', 'Protein', 'Vegetables', 'Fruit', 'Dairy', 'Drinks')),
  portion text not null check (char_length(portion) between 1 and 60),
  -- What it can clash with: ticked allergens and main ingredients.
  allergens text[] not null default '{}' check (cardinality(allergens) <= 40),
  calories int not null check (calories between 0 and 5000),
  sugar_g numeric(6, 1) check (sugar_g between 0 and 500),
  sodium_mg int check (sodium_mg between 0 and 20000),
  added_by_name text not null,
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create unique index own_foods_name on public.own_foods (clinic_id, lower(name)) where removed_at is null;
create index own_foods_clinic on public.own_foods (clinic_id);

alter table public.own_foods enable row level security;
revoke all on public.own_foods from anon, authenticated;
grant select, insert, update, delete on public.own_foods to service_role;
