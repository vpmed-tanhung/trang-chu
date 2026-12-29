-- Cho phép mỗi thuốc lưu nhiều ảnh: nâng giới hạn bản nháp từ 200.000 lên 2.000.000 byte.
-- Chạy một lần trong SQL Editor, sau thong_tin_thuoc_kiem_duyet.sql. Không xoá hay sửa dữ liệu đang có.
begin;
alter table public.pharmacy_drug_drafts drop constraint if exists pharmacy_drug_drafts_content_check;
alter table public.pharmacy_drug_drafts add constraint pharmacy_drug_drafts_content_check
  check (jsonb_typeof(content)='object' and octet_length(content::text)<=2000000);
commit;
