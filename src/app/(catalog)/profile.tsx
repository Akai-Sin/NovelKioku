"use client";
import { BackupCodes } from "./backup-codes";
import { SessionDevices } from "./session-devices";
import { GoogleAccount } from "./google-account";
import { RecoveryEmail } from "./recovery";
import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { account, useMember, useProfileUpdate } from "./account";
import {
  parseProfile,
  validLabel,
  validAvatar,
  type Profile,
} from "@/lib/admin-profile";
import { record } from "@/lib/story";
import { passwordAllowed } from "@/lib/credentials";
import { Destination } from "./destination";

type Setup = { factor: string; qr: string; secret: string };
async function portrait(file: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 5242880
  )
    throw new Error();
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    const side = Math.min(bitmap.width, bitmap.height);
    ctx.fillStyle = "#19253c";
    ctx.fillRect(0, 0, 192, 192);
    ctx.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      192,
      192,
    );
    const result = canvas.toDataURL("image/jpeg", 0.86);
    if (!validAvatar(result)) throw new Error();
    return result;
  } finally {
    bitmap.close();
  }
}
export function AccountView({ settings }: { settings: boolean }) {
  const member = useMember();
  const heading = settings ? "Cài đặt" : "Tài khoản";
  const [setup, setSetup] = useState<Setup | null>(null);
  if (setup && (settings || member === "guest" || member === "error"))
    setSetup(null);
  return (
    <section className="sheet profile">
      <h1>{heading}</h1>
      {member === "error" ? (
        <p role="alert">Không thể xác nhận tài khoản. Hãy tải lại trang.</p>
      ) : member === "pending" ? null : typeof member !== "object" ? (
        <Destination className="back" href="/login">
          Đăng nhập
        </Destination>
      ) : settings ? null : (
        <ProfileForm
          key={member.name}
          name={member.name}
          profile={member.profile}
          setup={setup}
          setSetup={setSetup}
        />
      )}
    </section>
  );
}
function ProfileForm({
  name,
  profile,
  setup,
  setSetup,
}: {
  name: string;
  profile: Profile | undefined;
  setup: Setup | null;
  setSetup: (value: Setup | null) => void;
}) {
  const update = useProfileUpdate();
  const [label, setLabel] = useState<string>();
  const [avatar, setAvatar] = useState<string | null>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const [panel, setPanel] = useState<"password" | "factor" | null>(
    setup ? "factor" : null,
  );
  const current = avatar === undefined ? profile?.avatar : avatar;
  const display = label ?? profile?.displayName ?? "";
  const active = profile?.twoFactor;
  const [retry, refresh] = useState(0);
  useEffect(() => {
    if (profile) return;
    let live = true;
    const timer = setTimeout(() => {
      if (live) setFailure("Không thể tải hồ sơ. Vui lòng thử lại.");
    }, 8000);
    if (retry)
      void account({ action: "profile" })
        .then(async (r) => {
          const value = parseProfile(await r.json());
          if (live) update(name, value);
        })
        .catch(() => {
          if (live) setFailure("Không thể tải hồ sơ.");
        });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [profile, name, update, retry]);
  function reset() {
    setNotice("");
    setFailure("");
  }
  async function submit(e: FormEvent<HTMLFormElement>, action: string) {
    e.preventDefault();
    if (busy) return;
    reset();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const displayName = display.trim();
    if (action === "saveProfile" && !validLabel(displayName))
      return setFailure(
        "Tên hiển thị cần 1–32 ký tự, gồm chữ, số, dấu cách hoặc . _ - '",
      );
    if (
      action === "password" &&
      (typeof values.nextPassword !== "string" ||
        !passwordAllowed(values.nextPassword) ||
        values.password === values.nextPassword ||
        values.confirm !== values.nextPassword)
    )
      return setFailure(
        "Dùng mật khẩu mới khác mật khẩu cũ, dài 14–128 ký tự và nhập lại trùng khớp.",
      );
    delete values.confirm;
    setBusy(true);
    try {
      const result = await account(
        action === "saveProfile"
          ? { action, displayName, avatar: current ?? null }
          : {
              action,
              ...values,
              ...(action === "activate" ? { factor: setup?.factor } : {}),
            },
      );
      if (!result.ok) throw new Error();
      const data: unknown = await result.json();
      if (action === "saveProfile") {
        update(name, parseProfile(data));
        setLabel(undefined);
        setAvatar(undefined);
        setNotice("Đã lưu hồ sơ.");
      } else if (
        action === "enroll" &&
        record(data) &&
        typeof data.factor === "string" &&
        typeof data.secret === "string" &&
        typeof data.qr === "string" &&
        data.qr.startsWith("data:image/svg+xml;base64,")
      ) {
        setSetup({ factor: data.factor, secret: data.secret, qr: data.qr });
      } else if (
        action === "logout" ||
        (record(data) && data.reauthenticate === true)
      ) {
        window.location.replace(action === "logout" ? "/" : "/login");
      } else throw new Error();
    } catch {
      setFailure(
        action === "saveProfile"
          ? "Không thể lưu hồ sơ. Hãy thử lại."
          : "Chưa thể hoàn tất. Kiểm tra mật khẩu, mã xác nhận hoặc thử lại sau.",
      );
    } finally {
      setBusy(false);
    }
  }
  const security =
    panel === "password"
      ? "password"
      : active
        ? "disable"
        : setup
          ? "activate"
          : "enroll";
  return (
    <>
      <form onSubmit={(e) => void submit(e, "saveProfile")}>
        <fieldset disabled={busy || !profile}>
          <label className="portrait">
            {current ? (
              <Image
                src={current}
                alt="Ảnh đại diện"
                width={108}
                height={108}
                loading="eager"
                decoding="sync"
                unoptimized
              />
            ) : (
              <span aria-hidden="true">
                {(display || name).slice(0, 1).toUpperCase()}
              </span>
            )}
            <input
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                reset();
                setBusy(true);
                try {
                  setAvatar(await portrait(file));
                } catch {
                  setFailure("Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.");
                } finally {
                  setBusy(false);
                }
              }}
            />
            Chọn ảnh đại diện
          </label>
          {current && (
            <button
              className="remove-photo"
              type="button"
              onClick={() => setAvatar(null)}
            >
              Xóa ảnh
            </button>
          )}
          <label>
            Tên tài khoản
            <input readOnly value={name} />
          </label>
          <label>
            Tên hiển thị
            <input
              required
              value={display}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={32}
              autoComplete="nickname"
            />
          </label>
          <button
            type="submit"
            className="control"
            disabled={avatar === undefined && label === undefined}
          >
            Lưu thay đổi
          </button>
        </fieldset>
      </form>
      <GoogleAccount name={name} />
      <RecoveryEmail name={name} />
      <SessionDevices key={"devices-" + name} name={name} />
      {(["password", "factor"] as const).map((key) => (
        <div className="profile-option" key={key}>
          <button
            type="button"
            className="toggle-option"
            disabled={busy || !profile}
            aria-expanded={panel === key}
            onClick={() => {
              reset();
              setPanel(panel === key ? null : key);
              setSetup(null);
            }}
          >
            {key === "password" ? "Đổi mật khẩu" : "2FA Authenticator"}
            {key === "factor" && profile && (
              <small>{active ? "Đã bật" : "Chưa bật"}</small>
            )}
            <span aria-hidden="true">{panel === key ? "−" : "+"}</span>
          </button>
          {key === "factor" && panel === key && active && <BackupCodes />}
          {panel === key && (
            <form
              key={security}
              method="post"
              onSubmit={(e) => void submit(e, security)}
            >
              <fieldset disabled={busy}>
                {security !== "activate" && (
                  <label>
                    Mật khẩu hiện tại
                    <input
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      required
                      maxLength={256}
                    />
                  </label>
                )}
                {key === "password" && (
                  <>
                    <label>
                      Mật khẩu mới
                      <input
                        name="nextPassword"
                        type="password"
                        autoComplete="new-password"
                        minLength={14}
                        maxLength={256}
                        required
                      />
                    </label>
                    <label>
                      Nhập lại mật khẩu mới
                      <input
                        name="confirm"
                        type="password"
                        autoComplete="new-password"
                        required
                      />
                    </label>
                  </>
                )}
                {security === "activate" && setup && (
                  <>
                    <p>
                      Quét mã bằng ứng dụng Authenticator hoặc nhập khóa bên
                      dưới. Lưu khóa ở nơi an toàn trước khi bật.
                    </p>
                    <Image
                      className="setup-qr"
                      src={setup.qr}
                      alt="Mã QR Authenticator"
                      width={196}
                      height={196}
                      unoptimized
                    />
                    <code>{setup.secret}</code>
                  </>
                )}
                {(security === "activate" || security === "disable") && (
                  <label>
                    Mã Authenticator
                    <input
                      name="code"
                      required
                      pattern="[0-9]{6}"
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="one-time-code"
                    />
                  </label>
                )}
                {security !== "enroll" && (
                  <p>
                    Sau khi xác nhận, bạn cần đăng nhập lại trên các thiết bị.
                  </p>
                )}
                <button type="submit" className="control">
                  {
                    {
                      password: "Đổi mật khẩu",
                      enroll: "Tạo mã QR",
                      activate: "Bật 2FA",
                      disable: "Tắt 2FA",
                    }[security]
                  }
                </button>
              </fieldset>
            </form>
          )}
        </div>
      ))}
      {failure && <p role="alert">{failure}</p>}
      {failure && !profile && (
        <button
          className="control"
          onClick={() => {
            reset();
            refresh((n) => n + 1);
          }}
        >
          Thử lại
        </button>
      )}
      {notice && <p role="status">{notice}</p>}
      <div className="tools">
        <Destination href="/library" className="back">
          Thư viện của tôi
        </Destination>
        <form onSubmit={(e) => void submit(e, "logout")}>
          <button disabled={busy} type="submit" className="control">
            Đăng xuất
          </button>
        </form>
      </div>
    </>
  );
}
