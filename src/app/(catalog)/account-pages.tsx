"use client";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { factorCode } from "@/lib/factor-codes";
import { username, passwordAllowed } from "@/lib/credentials";
import { SessionDevices } from "./session-devices";
import { GoogleAccount } from "./google-account";
import { RecoveryForm, RecoveryEmail } from "./recovery";
import { AccountView } from "./profile";
import Library from "./library-view";
import {
  account,
  useLists,
  useMember,
  useSignedIn,
  useReturning,
} from "./account";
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
  const loginForm = useRef<HTMLFormElement>(null);
  const [lost, setLost] = useState(false);
  const [restored, setRestored] = useState(false);
  const [otp, requireCode] = useState(false);
  const reader = useLists().view?.reader;
  const [forgot, setForgot] = useState(false);
  const [join, register] = useState(false);
  const title = join ? "Tạo tài khoản" : "Đăng nhập";
  const disabled = busy || member !== "guest";
  async function submit(data: Record<string, string>) {
    setBusy(true);
    setRestored(false);
    message("");
    try {
      const result = await account(data);
      if (result.status === 409) {
        requireCode(true);
        setBusy(false);
        return;
      }
      if (result.ok) {
        if (data.action === "lostFactor") {
          setLost(false);
          requireCode(false);
          loginForm.current?.reset();
          setRestored(true);
          setBusy(false);
          return;
        }
        if (data.action === "logout") {
          window.location.replace("/");
          return;
        }
        if (!data.name) throw new Error();
        const response: unknown = await result.json();
        if (
          response &&
          typeof response === "object" &&
          "reader" in response &&
          response.reader === true
        ) {
          window.location.replace("/");
          return;
        }
        // Reuse the public layout and library view. Reloads resolve the normal route.
        window.history.replaceState(null, "", "/");
        signedIn(data.name);
        window.scrollTo(0, 0);
        return;
      }
    } catch {}
    message(
      data.action === "lostFactor"
        ? "Không xác nhận được việc gỡ 2FA. Hãy thử đăng nhập lại và kiểm tra thông tin trước khi dùng mã khác."
        : data.action === "logout"
          ? "Không xác nhận được việc đăng xuất. Hãy tải lại trang."
          : join
            ? "Không thể tạo tài khoản. Hãy thử tên khác hoặc thử lại sau."
            : "Không thể đăng nhập. Hãy kiểm tra thông tin và mã xác nhận nếu đã bật 2FA.",
    );
    setBusy(false);
  }
  if (reader)
    return (
      <section className="sheet account">
        <h1>Tài khoản độc giả</h1>
        <p>{reader}</p>
        <GoogleAccount key={"google" + reader} name={reader} />
        <RecoveryEmail key={reader} name={reader} />
        <SessionDevices key={"devices-" + reader} name={reader} />
        <div className="tools">
          <Destination href="/favorite">Yêu thích</Destination>
          <Destination href="/collection">Bộ sưu tập</Destination>
          <button
            className="control"
            disabled={busy}
            onClick={() => void submit({ action: "logout" })}
          >
            Đăng xuất
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </section>
    );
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
  if (forgot)
    return (
      <section className="sheet account">
        <h1>Quên mật khẩu</h1>
        <RecoveryForm />
        <button
          className="reveal"
          type="button"
          onClick={() => setForgot(false)}
        >
          ← Quay lại đăng nhập
        </button>
      </section>
    );
  return (
    <section className="sheet account">
      <h1>{title}</h1>
      <form
        aria-busy={member === "visitor"}
        ref={loginForm}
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
          if (lost && !factorCode(code)) {
            message("Hãy nhập đúng mã khôi phục 2FA.");
            return;
          }
          show(false);
          void submit({
            action: lost ? "lostFactor" : join ? "joinReader" : "login",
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
            autoComplete={join ? "new-password" : "current-password"}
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
        {otp && !lost && (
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
        {lost && (
          <div key="lost">
            <label>
              Mã khôi phục 2FA
              <input
                name="code"
                type="password"
                autoComplete="off"
                required
                maxLength={35}
                disabled={disabled}
              />
            </label>
            <p>
              Gỡ Authenticator sẽ đăng xuất tất cả thiết bị và hủy toàn bộ mã dự
              phòng. Bạn cần đăng nhập lại để bật 2FA.
            </p>
          </div>
        )}
        {otp && (
          <button
            className="reveal"
            type="button"
            disabled={disabled}
            onClick={() => {
              setLost(!lost);
              message("");
            }}
          >
            {lost
              ? "Dùng mã Authenticator"
              : "Mất Authenticator? Dùng mã dự phòng"}
          </button>
        )}
        {restored && (
          <p role="status">
            Đã gỡ Authenticator và đăng xuất tất cả thiết bị. Hãy đăng nhập lại,
            vào Tài khoản → 2FA Authenticator để thiết lập lại và tạo bộ mã mới.
          </p>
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
          {lost ? "Gỡ 2FA và đăng xuất tất cả thiết bị" : title}
        </button>
        {join && (
          <p>
            Tên đăng nhập gồm 3–32 chữ cái không dấu, số hoặc dấu gạch dưới. Mật
            khẩu từ 14 đến 128 ký tự.
          </p>
        )}
      </form>
      {!join && <GoogleAccount disabled={disabled} />}
      {!join && (
        <button
          className="reveal"
          type="button"
          disabled={disabled}
          onClick={() => {
            setLost(false);
            setRestored(false);
            setForgot(true);
            requireCode(false);
            message("");
            show(false);
          }}
        >
          Quên mật khẩu?
        </button>
      )}
      <button
        className="reveal"
        type="button"
        disabled={busy}
        onClick={() => {
          setLost(false);
          setRestored(false);
          register(!join);
          requireCode(false);
          show(false);
          message("");
        }}
      >
        {join ? "Quay lại đăng nhập" : "Tạo tài khoản"}
      </button>
      <Destination className="back" href="/">
        ← Về trang chủ
      </Destination>
    </section>
  );
}
