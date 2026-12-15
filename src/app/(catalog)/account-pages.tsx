"use client";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { username, passwordAllowed } from "@/lib/credentials";
import { AccountView } from "./profile";
import Library from "./library-view";
import { account, useMember, useSignedIn, useReturning } from "./account";
import { Destination } from "./destination";
export default function AccountPages() {
  const path = usePathname();
  if (path === "/library") return <Library />;
  if (path === "/account" || path === "/setting")
    return <AccountView settings={path === "/setting"} />;
  return <Login />;
}
function Login() {
  const returning = useReturning();
  const member = useMember();
  const signedIn = useSignedIn();
  const [busy, setBusy] = useState(false);
  const [error, message] = useState("");
  const [visible, show] = useState(false);
  const [otp, requireCode] = useState(false);
  const title = "Đăng nhập";
  const disabled = busy || member !== "guest";
  async function submit(data: Record<string, string>) {
    setBusy(true);
    message("");
    try {
      const result = await account(data);
      if (result.status === 409) {
        requireCode(true);
        setBusy(false);
        return;
      }
      if (result.ok) {
        if (data.action === "logout") {
          window.location.replace("/");
          return;
        }
        if (!data.name) throw new Error();
        // Reuse the public layout and library view. Reloads resolve the normal route.
        window.history.replaceState(null, "", "/");
        signedIn(data.name);
        window.scrollTo(0, 0);
        return;
      }
    } catch {}
    message(
      data.action === "logout"
        ? "Không xác nhận được việc đăng xuất. Hãy tải lại trang."
        : "Không thể đăng nhập. Hãy kiểm tra thông tin và mã xác nhận nếu đã bật 2FA.",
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
          <Destination className="back" href="/account">
            Tài khoản
          </Destination>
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
      <h1>Đăng nhập</h1>
      <form
        aria-busy={member === "visitor"}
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
          const code = String(values.get("code") ?? "");
          show(false);
          void submit({
            action: "login",
            name,
            password,
            ...(otp ? { code } : {}),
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
          />
        </label>
        <label>
          Mật khẩu
          <input
            name="password"
            required
            disabled={disabled}
            type={visible ? "text" : "password"}
            autoComplete="current-password"
          />
        </label>
        <button
          type="button"
          className="reveal"
          disabled={disabled}
          onClick={() => show(!visible)}
        >
          {visible ? "Ẩn" : "Hiện"} mật khẩu
        </button>
        {otp && (
          <label>
            Mã Authenticator
            <input
              inputMode="numeric"
              name="code"
              autoComplete="one-time-code"
              required
              pattern="[0-9]{6}"
              maxLength={6}
              disabled={disabled}
            />
          </label>
        )}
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
