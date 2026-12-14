import { Destination } from "../destination";
export default function ImportNovel() {
  return (
    <section className="sheet">
      <h1>Đăng truyện</h1>
      <p>Thêm bản dịch tiếng Việt vào thư viện riêng.</p>
      <label>
        Tên truyện
        <input disabled placeholder="Nhập tên truyện" />
      </label>
      <label>
        Mô tả
        <input disabled placeholder="Giới thiệu ngắn" />
      </label>
      <p className="hint">Bản mẫu chưa nhận tệp hoặc lưu dữ liệu.</p>
      <Destination className="btn" href="/library">
        Về thư viện
      </Destination>
    </section>
  );
}
