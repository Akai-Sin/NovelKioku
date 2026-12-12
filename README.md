<div align="center">
  <img src="public/icon.png" alt="Biểu tượng NovelKioku" width="108">
  <h1>NovelKioku</h1>
  <hr>
  <p><strong>Không gian lưu giữ những câu chuyện.</strong></p>
  <p>Thư viện riêng cho những bộ web novel đã được dịch sang tiếng Việt.<br>
  Được thiết kế để sắp xếp các chương, đọc tiếp từ chỗ đã dừng và biên tập bản dịch trong cùng một không gian.</p>
  <p>
    <a href="https://novelkioku.com"><img src="https://img.shields.io/badge/Website-novelkioku.com-6D588F?style=flat-square" alt="Website chính thức"></a>
    <a href="PROJECT_STATUS.md"><img src="https://img.shields.io/badge/Tr%E1%BA%A1ng%20th%C3%A1i-Development%20Preview-42465E?style=flat-square" alt="Trạng thái bản xem trước kỹ thuật"></a>
    <img src="https://img.shields.io/badge/N%E1%BB%81n%20t%E1%BA%A3ng-Next.js%20%C2%B7%20TypeScript-565377?style=flat-square" alt="Next.js và TypeScript">
  </p>
  <p>
    <a href="#không-gian-novelkioku">Khám phá</a> ·
    <a href="#chạy-từ-mã-nguồn">Chạy từ mã nguồn</a> ·
    <a href="ROADMAP.md">Lộ trình</a>
  </p>
</div>

---

## Không gian NovelKioku

NovelKioku hướng đến một góc đọc yên tĩnh, với nền xanh đen và sắc lavender dịu. Giao diện tối giản để người đọc tập trung vào câu chuyện, kể cả khi đọc trên màn hình điện thoại.

| Không gian | Định hướng |
| --- | --- |
| **Novel Library** | Sắp xếp các bộ truyện, quản lý thứ tự chương và lưu thông tin nguồn của bản dịch. |
| **Novel Reader** | Đọc trên máy tính và điện thoại, đánh dấu chương và tiếp tục từ vị trí đã lưu. |
| **Translation Studio** | Biên tập chương tiếng Việt, lưu bản nháp, chỉnh định dạng, thống nhất thuật ngữ và xem lịch sử chỉnh sửa. |

## Trạng thái phát triển

Website hiện chạy bản xem trước kỹ thuật với trang giới thiệu và điểm kiểm tra hoạt động. Các không gian đọc và biên tập trong bảng là định hướng của sản phẩm. Phần mềm đang ở **Phase 02 · System Architecture**, song song với việc xác minh hạ tầng của **Phase 01 · Foundation**. [Tiến độ dự án](PROJECT_STATUS.md) · [Lộ trình](ROADMAP.md)

## Chạy từ mã nguồn

Cần **Git**, **Node.js 24 LTS** và **pnpm 11.29.0**. Các lệnh cài đặt dùng lockfile đã commit.

```sh
git clone https://github.com/Akai-Sin/NovelKioku.git
cd NovelKioku
npm install --global pnpm@11.29.0
pnpm install --frozen-lockfile
pnpm dev
```

Trên Windows, có thể chạy `powershell -NoProfile -File .\scripts\check-env.ps1` từ thư mục dự án sau khi cài pnpm để kiểm tra môi trường.

Mở [trang giới thiệu](http://localhost:3000) hoặc kiểm tra tiến trình ứng dụng tại [`/api/health`](http://localhost:3000/api/health). Điểm kiểm tra này chỉ xác nhận ứng dụng đang chạy. Dừng máy chủ bằng `Ctrl+C`.

```sh
pnpm audit --audit-level high
pnpm check
```

`pnpm check` chạy lint, kiểm tra kiểu, kiểm thử, build và kiểm tra HTTP trên máy chủ production cục bộ. Giữ cổng `3100` trống để bước kiểm tra HTTP chạy được. CI chạy trên Linux và Windows. [GitHub Actions](https://github.com/Akai-Sin/NovelKioku/actions)

## Nội dung và quyền riêng tư

Mã nguồn công khai trên GitHub. Thư viện, nội dung chương và dữ liệu đọc được thiết kế cho truy cập riêng. Phạm vi nội dung chương chỉ gồm bản dịch tiếng Việt. URL nguồn hoặc mã chương gốc có thể được giữ dưới dạng thông tin tham chiếu.

Kiến trúc dự kiến dùng **Supabase PostgreSQL** cho danh mục, lịch sử phiên bản và tiến độ đọc, **Cloudflare R2** riêng tư cho nội dung chương và **Vercel** cho ứng dụng web. Bản xem trước chỉ dành cho nội dung minh họa. Dữ liệu thật chỉ được đưa vào sau khi xác minh xác thực, phân quyền, mã hóa và khôi phục. [Tài liệu Foundation](docs/phase-01-foundation.md)
