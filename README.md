# Tiếng Anh Từ Số 0 — Cầm Tay Chỉ Việc Đến Giao Tiếp Thành Thạo

Ứng dụng web PWA thiết kế riêng cho người Việt **hoàn toàn chưa biết gì về tiếng Anh** bắt đầu từ con số 0 tuyệt đối cho đến giao tiếp tự tin với người nước ngoài (tiếng Anh giao tiếp phổ thông, tự động dùng giọng tiếng Anh sẵn có trên máy — không ép giọng Anh hay Mỹ).

## Tính năng cốt lõi cho người mới
- **Chế độ Người mới (`🌱 Số 0`) bật sẵn**: Ẩn ký hiệu IPA/thuật ngữ khó hiểu, hiển thị **cách đọc gần giống tiếng Việt cỡ lớn**, tốc độ đọc thoải mái (`0.85×`) và nút **🐢 Đọc tách từng từ** phát sáng từng chữ.
- **88 bài học ngắn 5 phút (5 từ/bài) — Cầm tay chỉ việc 4 bước**: Nghe làm quen → Nghe chọn nhanh (3 đáp án) → Xếp mảnh ghép thành câu → Tập nói theo, tự hẹn ngày ôn lại theo **SRS (`1 → 3 → 7 → 14 → 30 ngày`)**.
- **🧩 Xưởng Ghép Câu Tự Động (3 chạm)**: Chọn `[Người] + [Ý muốn/Hành động] + [Thứ cần]` bằng tiếng Việt → tự ghép 320 câu tiếng Anh chuẩn ngữ pháp, kèm cách đọc tiếng Việt, giải thích 1 dòng và đọc tách từng từ.
- **440 mục (7 chặng: Số 0 → C1) + 14 Hội thoại đóng vai** (mở đầu bằng 2 đoạn Số 0 siêu ngắn 2–5 từ/câu), Flashcard 3D, Trắc nghiệm nghe, Ghép thẻ tính giờ, Mic chấm phát âm và dùng offline PWA.
- **📘 Ngữ pháp & Quy tắc (24 chủ điểm · 72 bài tập)**: 4 nhóm (Số 0 · A1–A2 · B1 · B2–C1), mỗi chủ điểm có công thức, quy tắc 1 dòng, so sánh ✅ Đúng / ❌ Hay sai, ví dụ bấm nghe và 3 bài tập có giải thích; đề luyện tổng hợp theo nhóm và ôn lại theo SRS (nhắc trên banner "Đến hạn ôn"). Sổ 440 mục nằm trong tab Luyện tập.

## Kiểm thử
```bash
node --check core.js && node --check app.js && node --check sw.js
node tests/core.test.mjs
```
