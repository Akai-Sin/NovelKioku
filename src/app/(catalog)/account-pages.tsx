"use client";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { username, passwordAllowed } from "@/lib/credentials";
import Library from "./library-view";
import { account, useMember, useSignedIn, useReturning } from "./account";
import { Destination } from "./destination";
export default function AccountPages() {
  return usePathname() === "/library" ? <Library /> : <Login />;
}
function Login() {
  const returning = useReturning();
  const member = useMember();
  const signedIn = useSignedIn();
  const [busy, setBusy] = useState(false);
  const [error, message] = useState("");
  const [visible, show] = useState(false);
  const title = "Đăng nhập";
  const disabled = busy || member !== "guest";
  async function submit(data: Record<string, string>) {
    setBusy(true);
    message("");
    try {
      const result = await account(data);
      if (result.ok) {
        if (data.action === "logout") {
          window.location.replace("/");
          return;
        }
        if (!data.name) throw new Error();
        // Reuse the public layout and library view. Reloads resolve the normal route.
        window.history.replaceState(null, "", "/library");
        signedIn(data.name);
        window.scrollTo(0, 0);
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
  if (member === "error")
    return <p role="alert">Không thể kết nối. Vui lòng tải lại trang.</p>;
  if (member === "pending")
    return (
      <section className="sheet account" aria-busy="true">
        <h1>{returning ? "Quản trị" : "Đăng nhập"}</h1>
      </section>
    );
  if (typeof member === "object")
    return (
      <section className="sheet account">
        <h1>Quản trị</h1>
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
      <h1>Đăng nhập quản trị</h1>
      <p>
        Đăng nhập sẽ được duy trì trên thiết bị này. Hãy đăng xuất khi dùng máy
        chung.
      </p>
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
            action: "login",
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
            autoComplete="current-password"
            aria-describedby="password-help"
          />
        </label>
        <small id="password-help">14–128 ký tự.</small>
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
        {error && <p role="alert">{error}</p>}
        <button
          className="control"
          type="submit"
          disabled={disabled}
          aria-busy={busy}
        >
          {title}
        </button>
      </form>
      <Destination className="back" href="/">
        ← Về trang chủ
      </Destination>
    </section>
  );
}
