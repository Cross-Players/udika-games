# PUNCH CALM – Vận hành HAI MÀN HÌNH (Bàn điều khiển + LED) · bản 0.9.0-rc.7

> Không cần Internet. Đã kiểm thử tự động hai cửa sổ thật trên một máy (xem `docs/BAO_CAO_NGHIEM_THU_v0.9.0-rc.7.md`).
> **Chưa nghiệm thu trên LED/HDMI vật lý và camera thật**. Hãy chạy thử đủ các bước dưới đây trước mỗi sự kiện.

## 1. Đấu nối
1. Laptop Windows → HDMI → bộ xử lý LED. Nhấn **Windows + P → Extend (Mở rộng)**. **Không chọn Duplicate** (Duplicate = mọi thao tác trên laptop hiện lên LED).
2. Camera (nếu chơi SOLO trên LED) cắm vào laptop, đặt trên/dưới màn LED, hướng về khu chơi.
3. Bấm **START PUNCH CALM.bat** → máy chủ chạy, trình duyệt mở **Bàn điều khiển** (`http://localhost:8780/control`).
   Trên chính laptop, bàn điều khiển tự điền mã; máy khác trong LAN phải nhập **mã PIN** (in trong cửa sổ máy chủ).
4. Bàn điều khiển → **Màn LED → Tìm màn hình** (trình duyệt hỏi quyền "quản lý cửa sổ" — cho phép) → **Mở LED trên [màn LED]**.
   Không có chức năng này (trình duyệt không hỗ trợ Window Management API, hoặc bạn từ chối quyền): dùng **chọn màn hình thủ công** trong cùng khu — nút **Màn bên PHẢI / Màn bên TRÁI màn chính**, hoặc nhập toạ độ **X / Y / Rộng / Cao** của màn LED (xem trong Windows → Settings → Display) → **Mở LED theo toạ độ**. Cách cuối cùng: **Mở / mở lại LED (cửa sổ)** rồi kéo cửa sổ sang màn LED.
5. **Bấm MỘT lần lên cửa sổ LED** (chuột hoặc phím bất kỳ) → LED vào toàn màn hình + bật âm thanh. Trình duyệt bắt buộc bước này; bàn điều khiển báo "chưa toàn màn hình / âm thanh chưa kích hoạt" cho tới khi làm.
6. SOLO trên LED lần đầu: cho phép camera cho trang `localhost:8780` (ví dụ mở "Chơi một màn hình" → bật camera một lần). Quyền được trình duyệt ghi nhớ, LED sẽ không hỏi lại.

Không cần chia sẻ màn hình, không cần OBS/vMix. LED là một cửa sổ riêng: **không có menu, không con trỏ chuột, không thông báo quản trị, không hiện lỗi kỹ thuật**.

## 2. PREVIEW – PROGRAM – TAKE
| Khu | Ý nghĩa |
|---|---|
| **PREVIEW** (viền xanh) | Bản nháp IM LẶNG. Chọn cảnh, sửa tiêu đề, tên đội, logo, KV, nhạc… chỉ đổi ở đây. LED KHÔNG nhận dữ liệu nháp. |
| **PROGRAM** (viền đỏ) | Đúng cái đang phát trên LED (vẽ cùng mã với LED). |
| **TAKE** | Phát bản nháp đang thấy lên LED. Máy chủ kiểm tra đúng bản nháp bạn đang nhìn (người khác vừa sửa → từ chối, không phát nhầm). TAKE không bắt đầu trận, không reset trận/camera. Bấm lại khi PREVIEW = PROGRAM → không làm gì. |

Điểm và đồng hồ của trận đang phát **tự cập nhật** trên LED, không cần TAKE.

**13 cảnh:** Chào mừng · KV/Logo · Video · Hướng dẫn (7 trò) · QR/Phòng chờ · Giới thiệu đội · Đếm ngược · Gameplay (SOLO hoặc ARENA) · Xếp hạng · Kết quả · Vinh danh · Tạm nghỉ · Kết thúc · Chờ (an toàn).
Ảnh, video, nhạc: **Thư viện media** (lưu trong `data/media` trên máy chủ). Chỉ dùng tài nguyên có quyền sử dụng.

## 3. Nút điều khiển
Các nút chính (TAKE, GIỮ HÌNH, BLACKOUT, TẮT TIẾNG, START / PAUSE / RESUME / KẾT THÚC) nằm trên **thanh thao tác cố định ở đỉnh** bàn điều khiển — luôn nhìn thấy kể cả khi cuộn, trên laptop 1366×768 và 1920×1080. Ngay dưới là **ô cảnh báo kỹ thuật** (đỏ/vàng) — chỉ hiện ở bàn điều khiển, không bao giờ lên LED. Cấu hình ít dùng (âm thanh, bố cục LED, quyền, media…) nằm trong mục **Cấu hình nâng cao** ở cuối trang.

| Nút | Tác dụng |
|---|---|
| TAKE | Phát cảnh PREVIEW lên LED |
| START / PAUSE / RESUME | Trận Arena đã gắn (chọn phòng ở "Trận ARENA") hoặc ván SOLO trên LED (khi đang phát cảnh Gameplay chế độ SOLO). PAUSE dừng đồng hồ và không nhận điểm mới; RESUME có đếm ngược đồng bộ |
| KẾT THÚC | Bấm 2 lần trong 10 giây (máy chủ kiểm). Chốt kết quả một lần, không nhận điểm sau khi chốt |
| Huỷ ván | Huỷ trận đang chạy (không lưu kết quả) |
| GIỮ HÌNH | LED đứng hình; trận vẫn chạy. Bỏ giữ → hiện ngay số liệu mới nhất |
| BLACKOUT | LED đen; trận vẫn chạy. Khôi phục → đúng cảnh đang phát (vẫn giữ hình nếu đang giữ) |
| TẮT TIẾNG | Tắt khẩn cấp toàn bộ âm thanh sân khấu (nhạc, video, game trên LED, đếm ngược, vinh danh) |
| Chuẩn bị nhanh: Xếp hạng / Vinh danh / Chờ | Đưa cảnh vào PREVIEW — vẫn phải TAKE |
| Mở / mở lại LED | Mở cửa sổ LED (đóng nhầm, rút HDMI). Trận không bị ảnh hưởng |
| Tải lại LED | Được cả khi đang có ván SOLO: máy chủ giữ điểm + thời gian còn lại, LED mở lại ở trạng thái "SẴN SÀNG CHƠI TIẾP" → bấm RESUME |

**VINH DANH (Arena) chỉ phát được sau khi TRỌNG TÀI xác nhận** (trang `/referee`, mã PIN trọng tài). Trước đó cảnh Kết quả ghi rõ "KẾT QUẢ TẠM — CHỜ TRỌNG TÀI XÁC NHẬN".

## 4. Quyền và nhiều kỹ thuật viên
- Vai trò: QUẢN TRỊ, ĐIỀU KHIỂN, TRỌNG TÀI (mã PIN riêng, kiểm tra ở máy chủ), MÀN LED (chỉ đọc), NGƯỜI CHƠI (chỉ chơi).
- Chỉ **một người giữ quyền điều khiển** (nút "Nhận quyền điều khiển"). Người khác vẫn xem được nhưng mọi lệnh bị từ chối.
- Đóng tab bàn điều khiển → quyền được trả ngay. Máy treo / mất mạng → quyền tự hết hạn sau 30 giây. QUẢN TRỊ có thể giành quyền bất kỳ lúc nào.
- Mọi thao tác ghi vào `data/show-audit.jsonl` (không ghi mã PIN). Đổi mã PIN: sửa `data/show-config.json` rồi khởi động lại.

## 5. Âm thanh
- **Nguồn sân khấu duy nhất là cửa sổ LED.** PREVIEW, ô PROGRAM và bàn điều khiển không bao giờ phát tiếng.
- Âm lượng riêng: nhạc nền/video · hiệu ứng game · đếm ngược · vinh danh. Chọn thiết bị ra (nếu trình duyệt hỗ trợ, Chrome/Edge).
- Thi đấu ARENA dùng loa sân khấu: **Cấu hình nâng cao → Âm thanh → "Tắt tiếng máy người chơi"** → mọi máy/điện thoại trong phòng đang gắn tự tắt tiếng (bỏ chọn = trả lại tiếng như trước). Áp dụng cả máy vào phòng sau đó.

## 6. Tỉ lệ màn LED
Bố cục LED: Tự theo màn LED, 16:9, 16:10, 4:3, 21:9, 32:9, tuỳ chỉnh (px). Vùng an toàn chỉnh từng cạnh (%). Khung game SOLO giữ 16:9 (khuyên dùng) để vật thể không méo, mục tiêu không bị cắt; phần dư là nền.

## 7. Chế độ ENGINE RIÊNG (rc.7, tuỳ chọn — mặc định vẫn là chế độ thường)
**Ý tưởng:** game và camera chạy trong một cửa sổ riêng tên **PUNCH CALM ENGINE**, nằm trên laptop phía sau Bàn điều khiển. Màn LED chỉ trình chiếu: vẽ các cảnh như thường, còn vùng game là hình chụp lại cửa sổ ENGINE ngay trên cùng máy (không qua mạng, không mở camera, không chạy AI). Vì vậy **đóng, tải lại hay mở lại LED, rút HDMI không chạm tới ván chơi và camera**.

**Cách dùng:**
1. Bấm `START PUNCH CALM - ENGINE RIENG (thu nghiem).bat` (cần Microsoft Edge, Windows có sẵn). Công cụ mở cửa sổ ENGINE và Bàn điều khiển.
2. Lần đầu: bấm **Cho phép** camera **một lần** trong cửa sổ ENGINE (trình duyệt sẽ ghi nhớ).
3. Trên Bàn điều khiển bấm **Mở / mở lại LED** như thường. LED tự mở ở chế độ TRÌNH CHIẾU và tự chọn cửa sổ ENGINE, không hỏi. Ô trạng thái hiện `ENGINE … · OK` và `LED (trình chiếu) … · hình game N fps`.
4. Không đóng cửa sổ ENGINE trong suốt sự kiện. Để nó nằm sau Bàn điều khiển cũng được: Edge được chạy với cờ không giảm tốc khi bị che. Đã đo trên máy thật: bị che hoàn toàn vẫn giữ 60 fps. **Không thu nhỏ (minimize)** cửa sổ này.

**Giới hạn (đo trên laptop Windows của khách hàng, GPU tích hợp):**
- Hình game trên LED **trễ thêm khoảng 71–73 ms** (trung vị), p95 khoảng 85 ms. Đo 300 khung.
- LED nhận **45–55 fps** thay vì 60 fps.
- Người chơi nhìn LED để đấm nên độ trễ này cảm nhận được. Vì vậy **mặc định vẫn là chế độ thường**: LED chạy game và giữ ván khi gặp sự cố theo cơ chế rc.6.
- Chọn ENGINE RIÊNG khi độ ổn định của LED quan trọng hơn vài chục mili-giây, ví dụ LED hay bị rút/cắm hoặc phải đổi máy chiếu giữa chương trình.
- Chưa nghiệm thu với camera thật và màn LED vật lý.

## 8. Sự cố
| Tình huống | Hệ thống làm gì / bạn làm gì |
|---|---|
| Đóng / tải lại bàn điều khiển | LED và trận chạy bình thường. Mở lại `/control` |
| Rút HDMI / đổi độ phân giải | Windows chuyển cửa sổ LED sang laptop; trận (và camera SOLO) chạy tiếp. Bàn điều khiển cảnh báo "ĐỔI MÀN HÌNH/ĐỘ PHÂN GIẢI". Cắm lại → **PAUSE** (nếu cần) → **Mở / mở lại LED** trên đúng màn hình → RESUME. Không có gì tự phát nhầm |
| Mất mạng LAN (thi đấu nhiều máy) | LED giữ cảnh; điểm đánh dấu "ĐIỂM TẠM THỜI"; tự đồng bộ khi có mạng |
| Máy chủ khởi động lại | LED, bàn điều khiển tự kết nối lại; cảnh đã phát, bảng điểm SOLO và kết quả đã chốt được khôi phục; ván SOLO đang dở được giữ ở "VÁN SOLO BỊ GIÁN ĐOẠN" để kỹ thuật viên RESUME / KẾT THÚC / Huỷ |
| Mất nhận diện (camera rút, che kín, lỗi camera) giữa ván SOLO | Game **tự tạm dừng an toàn** (đồng hồ đứng, không tính điểm). Bàn điều khiển báo đỏ **MẤT NHẬN DIỆN**; LED chỉ hiện "Tạm dừng" trung tính. Khắc phục camera → game tự đếm ngược chơi tiếp |
| Lỗi bất ngờ trên LED | Không hiện lên LED; bàn điều khiển hiện số lỗi. Dùng BLACKOUT trong lúc xử lý |
| Đóng / tải lại cửa sổ LED giữa ván SOLO | **Ván KHÔNG mất.** Máy chủ giữ điểm, số cú trúng/trượt, combo, thời gian còn lại (cập nhật mỗi 0,4 giây). Bàn điều khiển báo "VÁN SOLO BỊ GIÁN ĐOẠN — đã giữ X điểm, còn Y giây". Bấm **Mở / mở lại LED** → LED hiện "SẴN SÀNG CHƠI TIẾP" → **RESUME** (chơi tiếp từ điểm cũ) hoặc **KẾT THÚC** (chốt điểm đã giữ) hoặc **Huỷ ván**. Lưu ý: camera SOLO chạy trong cửa sổ LED nên khởi động lại cùng cửa sổ (~2–5 giây, chỉ MỘT phiên camera, không chạy trùng). Trận ARENA không bị ảnh hưởng |
