# Test của giao diện/backend cũ (bản tháng 9/2026)

Bảy test trong thư mục này được thêm vào repo ở commit `f12bbc8` (10/12/2026,
"fix", 487 file) cùng với bản phát hành 5.9.x cũ. Chúng kiểm tra cấu trúc của
trang chủ và backend ở thời điểm đó, nhưng cổng thông tin hiện tại
(`index.html` + `assets/platform-shell.js` + `assets/vpmed-access.js`) đã khác:

| Test | Vì sao không còn khớp |
| --- | --- |
| `test_global_auth_access.js` | Kiểm tra modal đăng nhập toàn cục `assets/js/global-auth.js` và thẻ công cụ ẩn sẵn; cổng mới dùng `vpmed-access.js` với `data-internal-only` / `data-guest-only`. |
| `test_header_navigation.js` | Kiểm tra menu xổ xuống "Giới thiệu"; thanh điều hướng mới là danh sách phẳng. |
| `test_ui_cleanup.js` | Kiểm tra nội dung tĩnh và bảng lịch sử của trang chủ cũ. |
| `test_mobile_supabase_recovery.js` | Kiểm tra `platform-shell.js` nạp `petct-qc-supabase-config.js`; cổng mới không nạp. |
| `test_petct_qc_integration.js` | Kiểm tra mô-đun QC PET/CT (`petctQcModule`) trong `index.html`; cổng mới chỉ có tính liều nhiều ca. |
| `test_pediatric_pkpd.js` | Kiểm tra `handlePediatricDosing` trong `apps-script/inpatient-order-review.gs`; bản `.gs` trong repo không có hàm này và cổng mới không gọi action đó. |
| `test_unified_clinical_review.js` | Kiểm tra action `review_bhyt` / `review_inpatient`, health check và prompt của `.gs` bản cũ; cổng mới gọi `analyzeBhytPrescriptionText` / `analyzeInpatientOrder`. |

CI (`.github/workflows/quality-gate.yml`) chỉ chạy `tests/*.js`, không chạy thư
mục con, nên các test này không làm đỏ Quality Gate. Chúng được giữ lại (không
xóa) để có thể viết lại cho kiến trúc mới. Muốn chạy thử, chuyển file về
`tests/` rồi chạy `node tests/<tên>.js` từ thư mục gốc repo.

Cần quyết định riêng (không phải lỗi CI):
- QC PET/CT (`assets/petct-qc*.js`, `supabase/qc_records.sql`) hiện không có
  lối vào trong cổng mới: giữ hay bỏ?
- Các trang cũ `cong-cu-*.html` còn gọi action `calculate_pediatric_antibiotic`
  mà bản `.gs` trong repo không có.
