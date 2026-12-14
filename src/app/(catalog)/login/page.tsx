"use client";
import { useState } from "react";
import { username, passwordAllowed } from "@/lib/credentials";
import { account, useMember } from "../account";
import { Destination } from "../destination";
export default function Login() {
  const member = useMember();
  const [register, change] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, message] = useState("");
  const [visible, show] = useState(false);
  const title = register ? "Đăng ký" : "Đăng nhập";
  const disabled = busy || member !== "guest";
  async function submit(data: Record<string, string>) {
    setBusy(true);
    message("");
    try {
      const result = await account(data);
      if (result.ok) {
        window.location.replace(data.action === "logout" ? "/" : "/library");
        return;
      }
    } catch {}
    message(
      data.action === "logout"
        ? "Không xác nhận được việc đăng xuất. Hãy tải lại trang."
        : "Không thể hoàn tất. Hãy kiểm tra tên đăng nhập, mật khẩu hoặc thử lại sau.",
    );
    setBusy(false);
  }
  if (typeof member === "object")
    return (
      <section className="sheet account">
        <h1>Tài khoản</h1>
        <p>
          Đã đăng nhập với tên <strong>{member.name}</strong>.
        </p>
        <div className="tools">
          <Destination className="btn" href="/library">
            Thư viện của tôi
          </Destination>
          <button
            className="control"
            disabled={busy}
            onClick={() => void submit({ action: "logout" })}
          >
            Đăng xuất
          </button>
        </div>
        <p role="alert">{error}</p>
      </section>
    );
  return (
    <section className="sheet account">
      <h1>{title}</h1>
      <div className="tools" role="group" aria-label="Chọn thao tác">
        {["Đăng nhập", "Đăng ký"].map((name, index) => (
          <button
            key={name}
            type="button"
            className="control"
            disabled={busy}
            aria-pressed={title === name}
            onClick={() => {
              change(index === 1);
              message("");
              show(false);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <form
        key={title}
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          if (disabled) return;
          const form = event.currentTarget;
          const values = new FormData(form);
          const name = username(String(values.get("username")));
          const password = String(values.get("password"));
          if (!name || !passwordAllowed(password)) {
            message("Kiểm tra tên đăng nhập và độ dài mật khẩu.");
            return;
          }
          form.reset();
          show(false);
          void submit({
            action: register ? "register" : "login",
            name,
            password,
          });
        }}
      >
        <label>
          Tên đăng nhập
          <input
            name="username"
            autoCapitalize="none"
            autoComplete="username"
            spellCheck={false}
            required
            disabled={disabled}
            minLength={3}
            maxLength={32}
            aria-describedby="username-help"
          />
        </label>
        <small id="username-help">
          3–32 ký tự gồm chữ cái a–z, số hoặc dấu gạch dưới. Không phân biệt hoa
          thường.
        </small>
        <label>
          Mật khẩu
          <input
            name="password"
            required
            disabled={disabled}
            type={visible ? "text" : "password"}
            autoComplete={register ? "new-password" : "current-password"}
            aria-describedby="password-help"
          />
        </label>
        <small id="password-help">
          15–128 ký tự.{" "}
          {register &&
            "Hãy lưu mật khẩu an toàn. Chưa hỗ trợ khôi phục qua email."}
        </small>
        <button
          type="button"
          className="reveal"
          disabled={disabled}
          onClick={() => show(!visible)}
        >
          {visible ? "Ẩn" : "Hiện"} mật khẩu
        </button>
        {member === "disabled" && (
          <p role="status">Chưa mở dịch vụ tài khoản trên môi trường này.</p>
        )}
        {member === "error" && (
          <p role="alert">Không thể kết nối. Vui lòng tải lại trang.</p>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="control" type="submit" disabled={disabled}>
          {busy ? "Đang xử lý…" : title}
        </button>
      </form>
      <Destination className="back" href="/">
        ← Về trang chủ
      </Destination>
    </section>
  );
}
