-- Thông tin thuốc: bản nháp -> dược sĩ kiểm duyệt -> hiển thị.
-- Chạy một lần, sau trang_chu_va_quyen_bien_tap_khoa_duoc.sql (dùng pharmacy_private.can_edit_content).
begin;

create table public.pharmacy_drug_drafts (
  drug_id text primary key check (drug_id ~ '^[a-z0-9-]{1,130}$'),
  content jsonb not null check (jsonb_typeof(content)='object' and octet_length(content::text)<=200000),
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
create table public.pharmacy_drug_published (
  drug_id text primary key references public.pharmacy_drug_drafts(drug_id),
  content jsonb not null,
  draft_revision integer not null,
  reviewer_name text not null check (length(btrim(reviewer_name)) between 2 and 120),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz not null default now()
);
create table public.pharmacy_drug_review_log (
  id bigint generated always as identity primary key,
  drug_id text not null,
  action text not null check (action in ('publish','unpublish')),
  content jsonb,
  reviewer_name text,
  actor uuid,
  at timestamptz not null default now()
);
alter table public.pharmacy_drug_drafts enable row level security;
alter table public.pharmacy_drug_published enable row level security;
alter table public.pharmacy_drug_review_log enable row level security;
revoke all on public.pharmacy_drug_drafts, public.pharmacy_drug_published, public.pharmacy_drug_review_log
  from public, anon, authenticated;

-- Bản nháp: chỉ người biên tập (Khoa Dược, admin).
grant select, insert(drug_id,content), update(content) on public.pharmacy_drug_drafts to authenticated;
create policy drug_drafts_editor_read on public.pharmacy_drug_drafts for select to authenticated
  using ((select pharmacy_private.can_edit_content()));
create policy drug_drafts_editor_insert on public.pharmacy_drug_drafts for insert to authenticated
  with check ((select pharmacy_private.can_edit_content()));
create policy drug_drafts_editor_update on public.pharmacy_drug_drafts for update to authenticated
  using ((select pharmacy_private.can_edit_content()))
  with check ((select pharmacy_private.can_edit_content()));

-- Bản đã duyệt: tài khoản đã được phê duyệt chỉ đọc. Không ai ghi trực tiếp.
grant select on public.pharmacy_drug_published to authenticated;
create policy drug_published_approved_read on public.pharmacy_drug_published for select to authenticated
  using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='approved'));
grant select on public.pharmacy_drug_review_log to authenticated;
create policy drug_log_editor_read on public.pharmacy_drug_review_log for select to authenticated
  using ((select pharmacy_private.can_edit_content()));

create function pharmacy_private.stamp_drug_draft()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  new.revision := case when tg_op='UPDATE' then old.revision+1 else 1 end;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
revoke all on function pharmacy_private.stamp_drug_draft() from public,anon,authenticated;
create trigger pharmacy_drug_draft_stamp before insert or update on public.pharmacy_drug_drafts
  for each row execute function pharmacy_private.stamp_drug_draft();

create function pharmacy_private.publish_drug(p_drug_id text, p_revision integer, p_reviewer text)
returns void language plpgsql security definer set search_path = ''
as $$
declare d public.pharmacy_drug_drafts;
begin
  if not pharmacy_private.can_edit_content() then
    raise exception 'Không có quyền kiểm duyệt' using errcode='42501';
  end if;
  select * into d from public.pharmacy_drug_drafts where drug_id=p_drug_id for update;
  if not found then raise exception 'Không có bản nháp'; end if;
  if d.revision is distinct from p_revision then
    raise exception 'Bản nháp đã thay đổi, hãy tải lại và đọc lại trước khi duyệt';
  end if;
  insert into public.pharmacy_drug_published(drug_id,content,draft_revision,reviewer_name,reviewed_by,reviewed_at)
  values (d.drug_id, d.content - 'editorNote', d.revision, btrim(p_reviewer), auth.uid(), now())
  on conflict (drug_id) do update set content=excluded.content, draft_revision=excluded.draft_revision,
    reviewer_name=excluded.reviewer_name, reviewed_by=excluded.reviewed_by, reviewed_at=excluded.reviewed_at;
  insert into public.pharmacy_drug_review_log(drug_id,action,content,reviewer_name,actor)
  values (d.drug_id,'publish',d.content - 'editorNote',btrim(p_reviewer),auth.uid());
end;
$$;

create function pharmacy_private.unpublish_drug(p_drug_id text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not pharmacy_private.can_edit_content() then
    raise exception 'Không có quyền kiểm duyệt' using errcode='42501';
  end if;
  delete from public.pharmacy_drug_published where drug_id=p_drug_id;
  if found then
    insert into public.pharmacy_drug_review_log(drug_id,action,actor) values (p_drug_id,'unpublish',auth.uid());
  end if;
end;
$$;
revoke all on function pharmacy_private.publish_drug(text,integer,text), pharmacy_private.unpublish_drug(text) from public,anon;
grant execute on function pharmacy_private.publish_drug(text,integer,text), pharmacy_private.unpublish_drug(text) to authenticated;

create function public.publish_drug_content(p_drug_id text, p_revision integer, p_reviewer text)
returns void language sql security invoker set search_path = ''
as $$ select pharmacy_private.publish_drug(p_drug_id,p_revision,p_reviewer); $$;
create function public.unpublish_drug_content(p_drug_id text)
returns void language sql security invoker set search_path = ''
as $$ select pharmacy_private.unpublish_drug(p_drug_id); $$;
revoke all on function public.publish_drug_content(text,integer,text), public.unpublish_drug_content(text) from public,anon;
grant execute on function public.publish_drug_content(text,integer,text), public.unpublish_drug_content(text) to authenticated;

commit;
