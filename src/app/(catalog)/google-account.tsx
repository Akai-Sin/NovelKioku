"use client";
import { AddressDialog } from "./address-dialog";
import { useState } from "react";
import { recoveryEmail } from "@/lib/recovery";
import { account } from "./account";
import { record } from "@/lib/story";

export function GoogleAccount({
  name,
  disabled,
}: {
  name?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState<string>();
  const [linked, setLinked] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(op: "start" | "unlink" | "status", password?: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await account({ action: "google", op, name, password });
      if (response.status === 503) {
        setError("Đăng nhập bằng Google chưa được bật.");
        return;
      }
      if (!response.ok) throw Error();
      const data: unknown = await response.json();
      if (!record(data)) throw Error();
      if (typeof data.linked === "boolean") {
        setEmail(data.linked ? recoveryEmail(data.email) : undefined);
        setLinked(data.linked);
      } else if (
        typeof data.url === "string" &&
        new URL(data.url).origin === "https://accounts.google.com"
      )
        window.location.assign(data.url);
      else throw Error();
    } catch {
      setError("Không thể thực hiện. Kiểm tra tài khoản và thử lại.");
    } finally {
      setBusy(false);
    }
  }
  const alert = error && <p role="alert">{error}</p>;
  if (!name)
    return (
      <>
        <button
          type="button"
          className="control google-login"
          disabled={busy || disabled}
          onClick={() => void run("start")}
        >
          Tiếp tục với Google
        </button>
        {alert}
      </>
    );
  return (
    <div className="profile-option">
      <button
        type="button"
        className="toggle-option"
        aria-expanded={open}
        disabled={busy}
        onClick={() => {
          if (!open) {
            setLinked(undefined);
            void run("status");
          }
          setOpen(!open);
        }}
      >
        Tài khoản Google<span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="recovery">
          {linked !== undefined ? (
            <AddressDialog
              title="Tài khoản Google"
              removeLabel={linked ? "Gỡ liên kết Google" : undefined}
              error={error}
              email={email}
              busy={busy}
              onClose={() => setError("")}
              hint={
                linked && !email
                  ? "Đăng nhập lại bằng Google để hiển thị địa chỉ email."
                  : undefined
              }
            >
              {(remove) => (
                <form
                  method="post"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (linked === undefined || busy) return;
                    const form = e.currentTarget;
                    const password = String(new FormData(form).get("password"));
                    form.reset();
                    void run(remove ? "unlink" : "start", password);
                  }}
                >
                  <label>
                    Mật khẩu hiện tại
                    <input
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      required
                      disabled={busy}
                    />
                  </label>
                  <button type="submit" className="control" disabled={busy}>
                    {remove ? "Gỡ liên kết Google" : "Chọn tài khoản Google"}
                  </button>
                </form>
              )}
            </AddressDialog>
          ) : (
            alert
          )}
        </div>
      )}
    </div>
  );
}
