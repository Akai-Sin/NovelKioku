import { Destination } from "../destination";
export default function Login() {
  return (
    <section className="sheet">
      <h1>Đăng nhập</h1>
      <p>
        Thư viện riêng chưa mở đăng nhập. Bạn có thể đọc thử các truyện mẫu mà
        không cần tài khoản.
      </p>
      <Destination className="btn" href="/library">
        Đọc truyện mẫu
      </Destination>
    </section>
  );
}
