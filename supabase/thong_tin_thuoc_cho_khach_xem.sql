-- Cho khách không đăng nhập đọc nội dung thuốc ĐÃ được dược sĩ kiểm duyệt.
-- Chạy một lần, sau thong_tin_thuoc_kiem_duyet.sql. Bản nháp và nhật ký vẫn chỉ người biên tập thấy.
begin;
-- Chạy lại nhiều lần cũng được.
drop policy if exists drug_published_approved_read on public.pharmacy_drug_published;
drop policy if exists drug_published_public_read on public.pharmacy_drug_published;
revoke select on public.pharmacy_drug_published from authenticated;
grant select (drug_id,content,draft_revision,reviewer_name,reviewed_at)
  on public.pharmacy_drug_published to anon, authenticated;
create policy drug_published_public_read on public.pharmacy_drug_published
  for select to anon, authenticated using (true);
commit;
