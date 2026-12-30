import { RecoveryForm } from "../recovery";
export default function Reset() {
  return (
    <section className="sheet account">
      <h1>Đặt lại mật khẩu</h1>
      <RecoveryForm reset />
      <a className="back" href="/login">
        ← Đăng nhập
      </a>
    </section>
  );
}

export const metadata = { title: "NovelKioku" };
