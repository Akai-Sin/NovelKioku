"use client";
import { useEffect, useRef, useState } from "react";
import { account } from "../(catalog)/account";
import { record } from "@/lib/story";
import "../(catalog)/catalog.css";

export default function GoogleCallback() {
  const started = useRef(false);
  const [otp, requireCode] = useState(false);
  const [error, fail] = useState(false);
  const [busy, setBusy] = useState(false);
  async function finish(
    op: string,
    code: string | null,
    state?: string | null,
  ) {
    try {
      const result = await account({ action: "google", op, code, state });
      if (result.status === 409) {
        requireCode(true);
        return;
      }
      if (!result.ok) throw Error();
      const body: unknown = await result.json();
      if (!record(body)) throw Error();
      window.location.replace(
        body.linked ? (body.reader ? "/login" : "/account") : "/",
      );
    } catch {
      fail(true);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.search);
    history.replaceState(history.state, "", "/google");
    void finish("finish", params.get("code"), params.get("state"));
  }, []);
  return (
    <div className="nk-catalog">
      <main>
        <section className="sheet account" aria-busy={busy}>
          <h1>NovelKioku</h1>
          <p>Xác thực bằng Google</p>
          {error ? (
            <>
              <p role="alert">
                Không thể xác thực. Hãy dùng mật khẩu để kiểm tra liên kết
                Google hoặc thử lại.
              </p>
              <a className="back" href="/login">
                ← Quay lại đăng nhập
              </a>
            </>
          ) : (
            otp && (
              <form
                method="post"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (busy) return;
                  setBusy(true);
                  void finish(
                    "factor",
                    String(new FormData(e.currentTarget).get("code")),
                  );
                }}
              >
                <label>
                  Mã Authenticator
                  <input
                    name="code"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    required
                    pattern="[0-9]{6}"
                    maxLength={6}
                  />
                </label>
                <button type="submit" className="control" disabled={busy}>
                  Xác nhận
                </button>
              </form>
            )
          )}
        </section>
      </main>
    </div>
  );
}
