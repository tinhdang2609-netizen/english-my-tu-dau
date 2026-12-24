# Tiếng Anh Mỹ Từ Số 0 — Cầm Tay Chỉ Việc Đến Giao Tiếp Thành Thạo (`en-US` · v2)

Ứng dụng web PWA thiết kế riêng cho người Việt **hoàn toàn chưa biết gì về tiếng Anh** bắt đầu từ con số 0 tuyệt đối cho đến giao tiếp tự nhiên với người Mỹ bản xứ (`en-US`).

## Điểm khác biệt cho người mới từ con số 0 (v2)
- **Mặc định bật Chế độ Người mới (`🌱 Số 0`)**: Ẩn ký hiệu IPA/thuật ngữ hàn lâm khó hiểu, ưu tiên **cách đọc gần giống tiếng Việt cỡ lớn**, tốc độ đọc thoải mái (`0.85×`) và nút **🐢 Đọc tách từng từ** phát sáng từng chữ.
- **Lộ trình Bài Học Ngắn 5 phút — Cầm tay chỉ việc 4 bước**: Chia toàn bộ 440 mục thành các bài ngắn 5 từ/bài (`Bài 1 → Bài 88`):
  1. **Nghe & Làm quen** (1 thẻ lớn duy nhất mỗi lúc, đọc chậm + tách từng từ)
  2. **Nghe chọn nhanh** (3 đáp án thân thiện ngay trên 5 từ vừa học, sai thử lại ngay)
  3. **Xếp mảnh ghép thành câu** (chạm từng từ rời để ghép câu tiếng Anh Mỹ, có nút gợi ý từng từ)
  4. **Bật miệng nói theo** (chấm điểm qua Mic hoặc tự xác nhận đã đọc to) → tự động đặt lịch ôn lại SRS ngày mai!
- **🧩 Xưởng Ghép Câu Tự Động (3 chạm)**: Chọn `[Người] + [Ý muốn/Hành động] + [Thứ cần]` bằng tiếng Việt → tự động chia ngữ pháp chuẩn Mỹ 100% (320 tổ hợp), hiện cách đọc tiếng Việt, giải thích 1 dòng siêu dễ hiểu, nghe chậm & đọc tách từng từ.

## Lộ trình 7 chặng (440 mục + 14 hội thoại Mỹ)

| Chặng | Cấp độ | Trọng tâm học chuẩn gốc Mỹ (`en-US`) | Số mục |
|---|---|---|---:|
| **Chặng 0** | Số 0 tuyệt đối | 16 từ bạn ĐÃ BIẾT sẵn, Ghép câu đầu đời (Tôi/Bạn + 8 động từ), 16 quy tắc đánh vần cực dễ (Phonics), 30 từ vàng gặp hằng ngày | **80** |
| **Chặng 1** | Phát âm Mỹ | Bảng chữ cái A–Z giọng Mỹ (26), 18 bí quyết giọng Mỹ (Flap T, R cong lưỡi, TH, bật hơi), Số đếm–tiền đô–ngày giờ (16) | **60** |
| **Chặng 2** | Sinh tồn A1 | Chào hỏi & lịch sự (22), Ăn uống–mua sắm–sân bay–Uber (24), 24 câu sinh tồn mở miệng ngay | **70** |
| **Chặng 3** | Đời thường A2 | Sinh hoạt hằng ngày & cảm xúc (25), Small Talk kiểu Mỹ (20), 20 khung ngữ pháp nói thực chiến | **65** |
| **Chặng 4** | Phản xạ Mỹ B1 | 25 quy tắc nối âm & giảm âm Mỹ (`gonna`, `wanna`, `gotta`, `didja`, `whatcha`...) + 40 Phrasal Verbs Mỹ | **65** |
| **Chặng 5** | Công việc B2 | Công sở–họp nhóm–phỏng vấn Mỹ (25) + Trình bày quan điểm & phản biện lịch sự (25) | **50** |
| **Chặng 6** | Bản xứ C1 | 30 thành ngữ Mỹ thông dụng + 20 tiếng lóng & văn hóa giao tiếp Mỹ | **50** |
| **Hội thoại** | Số 0 → C1 | **14 hội thoại đóng vai tại Mỹ** (mở đầu bằng 2 đoạn Số 0 siêu dễ chỉ 2–5 từ/câu → A1 → C1) | **14** |

## Kiểm thử
```bash
node --check core.js && node --check app.js && node --check sw.js
node tests/core.test.mjs
```
