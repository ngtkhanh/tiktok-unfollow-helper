# TikTok Unfollow Helper (Microsoft Edge Extension)

Extension **Microsoft Edge (Manifest V3)** giúp bạn quét và hủy follow các tài khoản **không follow lại** trên TikTok Web nhanh hơn, có kiểm soát tốc độ, **Quét thử (Dry-run)** trước khi hủy thật, **Whitelist** giữ lại tài khoản quan trọng và cơ chế **tự dừng an toàn** khi phát hiện CAPTCHA hoặc giới hạn tốc độ.

> **Lưu ý miễn trừ trách nhiệm:** Extension thao tác trực tiếp trên giao diện TikTok Web bạn đang đăng nhập với tốc độ do bạn cấu hình. Việc hủy follow hàng loạt quá nhanh có thể bị TikTok tạm giới hạn tính năng follow/unfollow (24–72h). Hãy luôn dùng **Quét thử (Dry-run)** trước và chia đợt hợp lý.

---

## Tính năng chính

- **Chỉ hủy tài khoản không follow lại:**
  - Tự động **giữ lại** tài khoản có nút `Friends` / `Follow back` (hoặc `Bạn bè` / `Follow lại`).
  - Tự động **giữ lại** mọi tài khoản nằm trong **Whitelist**.
  - Chỉ bấm hủy các tài khoản có nút `Following` (`Đang follow`).
  - Nếu gặp nhãn nút lạ hoặc trạng thái không rõ ràng → **tự bỏ qua** để tránh hủy nhầm.
- **Quét thử (Dry-run):** Cuộn và phân loại danh sách *Following* (tối đa `400` dòng/lần quét thử) để bạn kiểm tra trước ai sẽ bị hủy, ai được giữ lại.
- **Tùy chỉnh tốc độ linh hoạt:** Hỗ trợ từ nhanh (`0.1s`) đến an toàn (`3.5–7s`), tự nghỉ giải lao theo chu kỳ, giới hạn `1–2000` người/đợt.
- **Tự bảo vệ tài khoản (Safety Guard):**
  - Xác minh nút đổi từ `Following` → `Follow` ngay sau khi bấm; nếu nút không đổi trạng thái **2 lần liên tiếp** → tự dừng ngay (nghi ngờ TikTok rate-limit).
  - Phát hiện hộp thoại CAPTCHA hoặc cảnh báo thao tác quá nhanh → tự dừng ngay để bạn xử lý thủ công.
- **Lưu lịch sử & Xuất CSV:** Lưu danh sách đã hủy cục bộ trong trình duyệt (`chrome.storage.local`) và hỗ trợ xuất file `.csv` để đối chiếu.
- **Riêng tư & không thu thập dữ liệu:** Không gửi cookie, mật khẩu hay dữ liệu tài khoản ra bất kỳ máy chủ bên ngoài nào. Extension chỉ yêu cầu quyền `storage` và `activeTab`.

---

## Hướng dẫn cài đặt (Dành cho người mới)

### Bước 1: Tải mã nguồn về máy
- **Cách 1 (Khuyên dùng cho người mới):** Trên GitHub, bấm nút **Code** → **Download ZIP**, sau đó giải nén ra một thư mục cố định trên máy (ví dụ `D:\tiktok-unfollow-helper`).
  > *Không xóa thư mục này sau khi cài, vì Edge chạy extension trực tiếp từ đây.*
- **Cách 2 (Dùng Git):**
  ```powershell
  git clone <URL-repo-cua-ban>
  ```

### Bước 2: Cài extension vào Microsoft Edge
1. Mở Microsoft Edge, gõ lên thanh địa chỉ: `edge://extensions/` rồi nhấn **Enter**.
2. Bật công tắc **Developer mode** (Chế độ nhà phát triển) ở góc dưới bên trái (hoặc góc trên bên phải tùy phiên bản Edge).
3. Bấm nút **Load unpacked** (Tải tiện ích đã giải nén).
4. Chọn **thư mục gốc của dự án** (thư mục chứa file `manifest.json`).
5. *(Khuyên dùng)* Bấm biểu tượng mảnh ghép **Extensions** trên thanh công cụ Edge → bấm biểu tượng con mắt/ghim cạnh **TikTok Unfollow Helper** để ghim lên thanh công cụ.

---

## Hướng dẫn sử dụng từng bước

### Bước 1: Mở danh sách Following trên TikTok
1. Truy cập [tiktok.com](https://www.tiktok.com/) và đăng nhập tài khoản của bạn (khuyến nghị để giao diện **Tiếng Anh**, có hỗ trợ dự phòng Tiếng Việt).
2. Vào trang **Profile** (trang cá nhân) của bạn.
3. Bấm vào mục **Following** để mở hộp thoại danh sách những người bạn đang theo dõi.

### Bước 2: Thiết lập Whitelist & Tốc độ
Bạn có thể chỉnh trực tiếp trên **bảng nổi** ở góc dưới bên phải trang TikTok (nút **TT Unfollow**) hoặc bấm **icon extension trên thanh công cụ Edge**:
1. Nhập danh sách `@username` bạn muốn **luôn giữ lại** vào ô **Whitelist** (mỗi người một dòng hoặc cách nhau bởi dấu phẩy, ví dụ: `@id_1, @id_2`).
2. Chỉnh các thông số tốc độ (xem bảng giải thích bên dưới).
3. Bấm **Lưu cài đặt** (nếu nhập sai giới hạn, ô đó sẽ viền đỏ kèm thông báo lỗi cụ thể).

### Bước 3: Chạy Quét thử (Dry-run) trước
1. Đảm bảo hộp thoại **Following** đang mở.
2. Bấm **Quét thử (Dry-run)**.
3. Kiểm tra khu vực **Nhật ký / Xem trước**:
   - Người follow lại hiển thị `GIỮ (Friends)`
   - Người trong Whitelist hiển thị `GIỮ (Whitelist)`
   - Người không follow lại hiển thị `SẼ HỦY (Non-mutual)`

### Bước 4: Chạy Hủy theo đợt
1. Khi đã yên tâm với kết quả quét thử, bấm **Hủy theo đợt**.
2. Giữ tab TikTok mở trong lúc chạy. Bạn có thể bấm **Tạm dừng** bất cứ lúc nào.
3. Khi chạy xong đợt (hoặc cần lưu lại), bấm **Xuất CSV lịch sử** để tải file `tiktok-unfollowed-YYYY-MM-DD.csv`.

---

## Giải thích các thông số cài đặt

| Thông số | Mặc định | Giới hạn | Ý nghĩa |
|---|---:|---|---|
| **Tối đa / đợt** | `80` | `1 – 2000` | Số tài khoản tối đa sẽ hủy trong 1 lần bấm chạy. Khi đạt mốc này extension tự dừng (không khóa, bạn có thể bấm chạy tiếp đợt sau). |
| **Nghỉ sau mỗi** | `25` | `5 – 100` | Cứ hủy thành công từng này người thì tự tạm nghỉ một nhịp dài hơn để giảm nguy cơ bị TikTok chặn. |
| **Nghỉ min (s)** | `3.5` | `0.1 – 60` | Thời gian chờ tối thiểu (giây) giữa mỗi lượt hủy. |
| **Nghỉ max (s)** | `7` | `0.1 – 120` | Thời gian chờ tối đa (giây) giữa mỗi lượt hủy (phải `>= Nghỉ min`). Extension sẽ chọn ngẫu nhiên trong khoảng `min–max`. |
| **Nghỉ giải lao đợt (giây)** | `20` | `5 – 300` | Số giây đếm ngược nghỉ mỗi khi chạm mốc **Nghỉ sau mỗi**. |
| **Whitelist** | *(trống)* | Tự do | Danh sách `@username` hoặc link `https://www.tiktok.com/@username` luôn được giữ lại. |

### Gợi ý cấu hình theo nhu cầu
- **An toàn (khuyên dùng cho tài khoản chính):** `Tối đa / đợt = 80–120`, `Nghỉ min = 2–3.5s`, `Nghỉ max = 5–7s`, `Nghỉ sau mỗi = 25` (nghỉ `20s`).
- **Tốc độ nhanh:** `Nghỉ min = 0.1–0.5s`, `Nghỉ max = 0.3–1s`, `Tối đa / đợt = 150–300`. Lưu ý tốc độ càng nhanh thì càng dễ chạm giới hạn của TikTok; nếu thấy extension báo tự dừng do nút không đổi trạng thái, hãy nghỉ vài giờ rồi chạy tiếp.

---

## Xử lý sự cố thường gặp

- **"Không tìm thấy danh sách Following..."**
  → Bạn chưa mở popup **Following** trong trang Profile TikTok. Hãy bấm vào chữ **Following** trên trang cá nhân để danh sách hiện lên rồi bấm chạy lại.
- **"Extension vừa được reload. Hãy bấm F5 tải lại trang TikTok..."**
  → Bạn vừa cập nhật/Reload extension ở `edge://extensions/` nhưng chưa tải lại tab TikTok. Chỉ cần nhấn **F5** trên tab TikTok.
- **Extension tự dừng báo "Nút không đổi trạng thái 2 lần liên tiếp"**
  → TikTok đang tạm giới hạn thao tác hủy follow do chạy nhanh hoặc quá nhiều lượt. Hãy dừng lại nghỉ 1–24 giờ rồi chạy tiếp.
- **Extension tự dừng báo "Phát hiện CAPTCHA / giới hạn"**
  → Nếu thấy khung trượt xác minh của TikTok, hãy kéo xác minh thủ công xong rồi mới bấm chạy lại.
- **Đọc thêm tài liệu dạng PDF:** Xem file [Huong-dan-su-dung.pdf](./Huong-dan-su-dung.pdf) đi kèm trong repo.

---

## Cấu trúc dự án & Kiểm thử (Dành cho Developer)

```text
tiktok-unfollow-helper/
├── manifest.json            # Cấu hình Edge Extension Manifest V3
├── Huong-dan-su-dung.pdf    # Bản hướng dẫn sử dụng PDF cho người dùng cuối
├── icons/                   # Icon extension (16, 48, 128px)
├── src/
│   ├── content.js           # Bộ điều phối phiên quét & hủy follow trên TikTok
│   ├── core/
│   │   ├── classifier.js    # Phân loại Friends / Following / Whitelist
│   │   ├── safety.js        # Delay ngẫu nhiên, phát hiện CAPTCHA/rate-limit
│   │   ├── storage.js       # Validate, lưu cấu hình & lịch sử vào chrome.storage.local
│   │   └── csv.js           # Xuất lịch sử ra file CSV
│   ├── dom/
│   │   └── tiktokDom.js     # Đọc dòng tài khoản, cuộn tải thêm, bấm & xác minh nút
│   ├── ui/
│   │   ├── panel.js         # Bảng điều khiển nổi + cách ly focus-trap
│   │   └── panel.css        # Giao diện bảng điều khiển nổi
│   └── popup/
│       ├── popup.html       # Popup trên thanh công cụ Edge
│       └── popup.js         # Logic lưu cài đặt & mở nhanh bảng nổi
└── tests/                   # Bộ unit test bằng Node.js built-in test runner
```

Chạy unit test (yêu cầu Node.js >= 20, không cần cài thêm `node_modules`):
```powershell
npm test
```
