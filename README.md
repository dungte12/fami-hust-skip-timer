# FAMI HUST Skip Timer

Extension Chrome bỏ qua đồng hồ đọc tài liệu trên fami.hust.edu.vn (sohoa, phòng học kiểm tra) — tự lật hết trang PDF, đưa thời gian đọc còn lại về 0 và mở phần làm bài.

Từ khoá tìm kiếm: fami hust skip timer, bỏ qua thời gian đọc fami, skip đồng hồ đọc tài liệu HUST, fami sohoa extension, tự lật trang PDF fami, auto next fami hust.

Extension Chrome (Manifest V3). Một lần bấm icon trên thanh công cụ:

1. Tự bấm nút chuyển trang (`.next-button`) hết PDF hiện tại
2. Hết trang thì app tự chuyển sang PDF kế tiếp trong cùng chủ đề — script chạy tiếp
3. Hết PDF cuối của chủ đề → đặt "Thời gian đọc còn lại" về 0 → hiện panel "Thi thử / Thi"

## Cài (khoảng 2 phút)

1. Mở `chrome://extensions`
2. Bật **Developer mode** (góc trên bên phải)
3. Bấm **Load unpacked**, chọn thư mục `fami-hust-skip-timer`
4. Ghim icon ra thanh công cụ, mở tab fami rồi bấm icon

Không cần reload tab: `chrome.scripting.executeScript` inject thẳng vào tab đang mở khi bấm. Nếu đã load bản cũ, bấm nút reload (vòng xoay) ở thẻ extension trong `chrome://extensions`.

## Phạm vi

`background.js` kiểm tra URL bằng regex trước khi inject:

```js
/^https:\/\/fami\.hust\.edu\.vn\/sohoa\/phong-hoc\/kiem-tra\/\d+(?:\/|[?#].*)?$/
```

Tab khác → badge `×` màu xám, không inject gì. Permissions chỉ có `activeTab` và `scripting`; không có `host_permissions`, không gọi mạng, không đọc cookie/token, không thu thập dữ liệu.

## Cách hoạt động

Bundle `assets/index-b5e8ec0b.js`, component `nDr` (PDF viewer):

- `const [m,b] = useState(e)` với `e = readTime` = `chuong.thoi_gian_doc` (15 phút, lấy từ API)
- `setInterval(() => b(n => n>0 ? n-1 : 0), 60000)` — trừ 1 phút mỗi 60 giây, hoàn toàn client-side
- `_` (nút next): `c < l && u(c+1)`, `c === l && (r(), u(l+1), S(!0))`; `r()` là `onLastPageReached` của cha → chuyển `taiLieu` sang PDF kế tiếp trong `chuong.tai_lieus` nếu còn
- Render: `i && C && (m > 0 ? <cảnh báo> : <jDe .../>)` nên `m = 0` là đủ

Hook của `nDr` theo thứ tự: `0 totalPages, 1 page, 2 width, 3 height, 4 modal, 5 readTime, 6 reachedEnd(C), 7 scale`.
Script đọc hook trực tiếp từ React fiber của `#pdf-container`, bấm `.next-button` rồi chờ state đổi (page tăng / fiber key đổi sang PDF khác / `C=true`) trước khi bấm tiếp, cuối cùng `queue.dispatch(0)` ở hook #5.

Inject ở `world: 'MAIN'` vì `__reactFiber$*` là expando của page world.

Badge trên icon báo kết quả: `…` xanh dương = đang chạy, `OK` xanh lá = xong (tooltip có số PDF, số trang, đồng hồ cũ → 0), `!` đỏ = hook đổi hoặc lỗi, `×` xám = sai trang.

## Lưu ý

Đây là quy định "thời gian đọc tối thiểu" của học phần, không phải lỗi bảo mật. Extension chỉ bỏ cái đếm giờ ở client; server vẫn giữ các rule khác (`DOI_THOI_GIAN_THI`: chờ 10 phút giữa 2 lượt thi, `DANG_THI`, cửa sổ `extra.can_exam`, chấm điểm). Bỏ qua thời gian đọc là tự chịu trách nhiệm với quy định lớp.
