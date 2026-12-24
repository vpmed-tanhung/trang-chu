-- LỊCH SỬ CHỤP PET/CT. Chạy một lần trong Supabase SQL Editor.
-- Chỉ quản trị viên và tài khoản có trong petct_members mới đọc/ghi được.
begin;

create table if not exists public.petct_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.petct_members enable row level security;
revoke all on table public.petct_members from anon, authenticated;

create table if not exists public.petct_scans (
  id uuid primary key default gen_random_uuid(),
  scan_date date not null,
  patient_code text not null check (char_length(trim(patient_code)) between 1 and 40),
  weight_kg numeric not null check (weight_kg > 0),
  glucose_mmol numeric,
  prescribed_mci numeric not null,
  syringe_mci numeric not null,
  draw_ml numeric not null,
  inject_time time not null,
  scan_time time not null,
  fdg_lot text not null default '' check (char_length(fdg_lot) <= 60),
  cancelled boolean not null default false,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (scan_date, patient_code)
);

create or replace function public.is_petct_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.status = 'approved'
      and (p.role = 'admin'
        or exists (select 1 from public.petct_members m where m.user_id = p.id))
  );
$$;
revoke all on function public.is_petct_member() from public, anon;
grant execute on function public.is_petct_member() to authenticated;

alter table public.petct_scans enable row level security;
revoke all on table public.petct_scans from anon, authenticated;
grant select, insert, update, delete on table public.petct_scans to authenticated;

drop policy if exists "petct members only" on public.petct_scans;
create policy "petct members only" on public.petct_scans
for all to authenticated
using (public.is_petct_member())
with check (public.is_petct_member());

commit;

-- CẤP QUYỀN cho tài khoản khoa Y học hạt nhân (sửa email rồi chạy riêng):
-- insert into public.petct_members (user_id)
-- select id from public.profiles where lower(email) = lower('ten-tai-khoan@vpmed.vn')
-- on conflict do nothing;
