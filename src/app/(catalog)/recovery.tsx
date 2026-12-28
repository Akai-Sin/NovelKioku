"use client";
import { useState, useRef, useEffect, type FormEvent } from "react";
import { account } from "./account";
import { recoveryEmail, resetToken } from "@/lib/recovery";
import { passwordAllowed, username } from "@/lib/credentials";

export function RecoveryEmail({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="profile-option">
      <button
        type="button"
        className="toggle-option"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Email khôi phục<span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      {open && <RecoveryForm name={name} />}
    </div>
  );
}
export function RecoveryForm({
  name,
  reset = false,
}: {
  name?: string;
  reset?: boolean;
}) {
  const [disabled, disable] = useState(false);
  const [state, setState] = useState<{
    verified: boolean;
    pending: boolean;
    email?: string | undefined;
  }>();
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [message, tell] = useState("");
  const token = useRef("");
  useEffect(() => {
    if (reset && location.hash) {
      token.current = location.hash.slice(1);
      history.replaceState(history.state, "", location.pathname);
    }
    if (reset) return;
    let active = true;
    void account({
      action: "recovery",
      op: name ? "status" : "availability",
      name,
    })
      .then(async (r) => {
        if (!active) return;
        if (r.status === 503) {
          disable(true);
          return;
        }
        if (!name) {
          if (!r.ok) throw Error();
          setState({ verified: false, pending: false });
          return;
        }
        const body: unknown = await r.json();
        if (
          !r.ok ||
          !body ||
          typeof body !== "object" ||
          !("verified" in body) ||
          typeof body.verified !== "boolean" ||
          !("pending" in body) ||
          typeof body.pending !== "boolean"
        )
          throw Error();
        if (active)
          setState({
            verified: body.verified,
            pending: body.pending,
            email:
              body.verified && "email" in body
                ? recoveryEmail(body.email)
                : undefined,
          });
      })
      .catch(() => {
        if (active)
          fail("Không thể kiểm tra email. Hãy đóng và mở lại mục này.");
      });
    return () => {
      active = false;
    };
  }, [name, reset]);
  async function submit(e: FormEvent<HTMLFormElement>, op: string) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const fields = new FormData(form);
    const user = name ?? username(String(fields.get("name")));
    const password = String(fields.get("password") ?? "");
    const email = recoveryEmail(fields.get("email"));
    fail("");
    tell("");
    if (!user) return fail("Kiểm tra tên đăng nhập.");
    if ((op === "bind" || op === "forgot") && !email)
      return fail("Kiểm tra địa chỉ email.");
    if (
      reset &&
      (!passwordAllowed(password) || password !== fields.get("repeat"))
    )
      return fail("Mật khẩu phải có 14–128 ký tự và trùng khớp.");
    if (reset && !resetToken(token.current))
      return fail("Hãy mở lại liên kết trong email.");
    if (
      op === "remove" &&
      !window.confirm("Gỡ email khôi phục và hủy các liên kết cũ?")
    )
      return;
    setBusy(true);
    try {
      const result = await account({
        action: "recovery",
        op,
        name: user,
        email,
        password,
        code: reset ? token.current : fields.get("code"),
      });
      if (!result.ok) throw Error();
      form.reset();
      if (op === "forgot")
        tell(
          "Nếu thông tin khớp với email đã xác minh, bạn sẽ nhận được liên kết có hiệu lực trong 15 phút.",
        );
      if (reset) {
        token.current = "";
        tell("Đã đổi mật khẩu. Hãy đăng nhập lại.");
      }
      if (op === "bind") {
        setState({
          ...state,
          verified: state?.verified ?? false,
          pending: true,
        });
        tell("Nhập mã trong email trên thiết bị này trong 10 phút.");
      }
      if (op === "confirm" || op === "remove") {
        if (op === "confirm") {
          const response = await account({
            action: "recovery",
            op: "status",
            name: user,
          });
          const status: unknown = await response.json();
          if (
            !response.ok ||
            !status ||
            typeof status !== "object" ||
            !("verified" in status) ||
            status.verified !== true
          )
            throw Error();
          setState({
            verified: true,
            pending: false,
            email: "email" in status ? recoveryEmail(status.email) : undefined,
          });
        } else setState({ verified: false, pending: false });
        tell(op === "confirm" ? "Đã xác minh email." : "Đã gỡ email.");
      }
    } catch {
      fail(
        reset
          ? "Không thể đặt lại mật khẩu. Hãy yêu cầu liên kết mới."
          : "Không thể thực hiện. Kiểm tra thông tin hoặc thử lại sau.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!reset && !state && !disabled)
    return error ? <p role="alert">{error}</p> : null;
  if (disabled)
    return (
      <p role="status">
        Email khôi phục chưa được bật. Bạn vẫn có thể đăng nhập bằng mật khẩu
        hoặc tài khoản Google đã liên kết.
      </p>
    );
  return (
    <div className="recovery">
      {name && (
        <p className="verification">
          {state
            ? (state.verified ? "Đã xác minh" : "Chưa xác minh") +
              (state.pending ? " · Đang chờ mã" : "")
            : ""}
          {state?.verified && (
            <>
              <br />
              {state.email ?? "Xác minh lại email để hiển thị địa chỉ."}
            </>
          )}
        </p>
      )}
      {state?.pending && (
        <form method="post" onSubmit={(e) => void submit(e, "confirm")}>
          <label>
            Mã xác minh
            <input
              required
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{8}"
              maxLength={8}
            />
          </label>
          <button className="control" type="submit" disabled={busy}>
            Xác minh
          </button>
        </form>
      )}
      {(!message || name) && (
        <form
          method="post"
          onSubmit={(e) =>
            void submit(
              e,
              reset
                ? "redeem"
                : !name
                  ? "forgot"
                  : e.nativeEvent instanceof SubmitEvent &&
                      e.nativeEvent.submitter?.getAttribute("value") ===
                        "remove"
                    ? "remove"
                    : "bind",
            )
          }
        >
          <fieldset disabled={busy || (!reset && !state)}>
            {!name && (
              <label>
                Tên đăng nhập
                <input
                  autoComplete="username"
                  name="name"
                  required
                  maxLength={32}
                  autoCapitalize="none"
                />
              </label>
            )}
            {!reset && (
              <label>
                {name ? "Email khôi phục mới" : "Email đã xác minh"}
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  maxLength={254}
                  required={!name}
                />
              </label>
            )}
            {(reset || name) && (
              <label>
                {reset ? "Mật khẩu mới (14–128 ký tự)" : "Mật khẩu hiện tại"}
                <input
                  type="password"
                  name="password"
                  autoComplete={reset ? "new-password" : "current-password"}
                  required
                />
              </label>
            )}
            {reset && (
              <label>
                Nhập lại mật khẩu mới
                <input
                  type="password"
                  name="repeat"
                  autoComplete="new-password"
                  required
                />
              </label>
            )}
            <button type="submit" className="control">
              {reset
                ? "Đặt lại mật khẩu"
                : name
                  ? "Gửi mã xác minh"
                  : "Gửi liên kết khôi phục"}
            </button>
            {(state?.verified || state?.pending) && (
              <button type="submit" value="remove" className="reveal">
                Gỡ email khôi phục
              </button>
            )}
          </fieldset>
        </form>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
