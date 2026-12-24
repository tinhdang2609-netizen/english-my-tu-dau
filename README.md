# Tiếng Anh Mỹ Từ Số 0 — Giao Tiếp Thành Thạo (`en-US`)

Ứng dụng web PWA hoàn chỉnh giúp người Việt **hoàn toàn chưa biết gì về tiếng Anh** học theo lộ trình bài bản từ con số 0 cho đến giao tiếp tự nhiên với người Mỹ bản xứ (`en-US`).

## Lộ trình 6 chặng (360 mục cốt lõi + 12 hội thoại thực chiến)

| Chặng | Cấp độ | Nội dung trọng tâm | Số mục |
|---|---|---|---|
| **Chặng 0** | Số 0 | Bảng chữ cái A–Z giọng Mỹ (26), 18 âm & quy tắc Mỹ cốt lõi (Flap T, Rhotic R, TH, Schwa, bật hơi, âm cuối), Số đếm–tiền đô–giờ giấc (16) | **60** |
| **Chặng 1** | A1 Sinh tồn | Chào hỏi & lịch sự (22), Ăn uống–mua sắm–sân bay–Uber (24), 24 câu sinh tồn mở miệng ngay | **70** |
| **Chặng 2** | A2 Đời thường | Sinh hoạt hằng ngày & cảm xúc (25), Small Talk kiểu Mỹ (20), 20 khung ngữ pháp nói thực chiến | **65** |
| **Chặng 3** | B1 Phản xạ Mỹ | 25 quy tắc nối âm & giảm âm Mỹ (`gonna`, `wanna`, `gotta`, `didja`, `whatcha`...) + 40 Phrasal Verbs dùng hằng ngày | **65** |
| **Chặng 4** | B2 Công việc | Công sở–họp nhóm–phỏng vấn Mỹ (25) + Trình bày quan điểm & phản biện lịch sự (25) | **50** |
| **Chặng 5** | C1 Bản xứ | 30 thành ngữ Mỹ thông dụng + 20 tiếng lóng & văn hóa giao tiếp Mỹ | **50** |
| **Hội thoại** | A1 → C1 | 12 đoạn hội thoại đóng vai thực chiến tại Mỹ (76 lượt thoại có IPA, mẹo đọc Việt & văn hóa Mỹ) | **12** |

## Tính năng nổi bật
- **Chuẩn giọng Mỹ (`en-US`)**: Nghe tốc độ chuẩn (`1.0×`) và tốc độ chậm (`0.72×`) cho từng mục, câu ví dụ và từng lượt hội thoại.
- **Mẹo đọc tiếng Việt bật/tắt**: Hỗ trợ người bắt đầu từ con số 0 bật miệng ngay, tắt đi khi muốn luyện đọc thuần IPA.
- **🎤 Luyện nói chấm điểm qua Mic (`en-US`)**: Nhận diện giọng nói và tô màu từng từ khớp / cần sửa (hiểu cả dạng rút gọn Mỹ như `gonna`, `I'm`, `don't`).
- **💬 Studio Hội Thoại Đóng Vai**: Nghe cả đoạn liên tục hoặc bật chế độ ẩn lời thoại vai B để tự phản xạ trả lời người Mỹ.
- **⏰ Lặp lại ngắt quãng (SRS `1 → 3 → 7 → 14 → 30 ngày`)**: Tự hẹn ngày kiểm tra lại qua Flashcard 3D và Trắc nghiệm Nghe giọng Mỹ.
- **⚡ Ghép thẻ tính giờ & Lưu offline PWA**: Không cần tài khoản, hỗ trợ sao lưu JSON, xuất sổ tay Markdown UTF-8 (`.md`) và chia sẻ trực tiếp bằng đường link.

## Kiểm thử
```bash
node --check core.js && node --check app.js && node --check sw.js
node tests/core.test.mjs
```
