import { initialView } from "./initial-view";
import { publication } from "@/infrastructure/publication";
import type { ReactNode } from "react";
import { cookies, headers } from "next/headers";
import { accountCookie } from "@/app/account-cookie";
import { Header } from "./header";
import "./catalog.css";
import { AccountProvider } from "./account";

export const dynamic = "force-dynamic";

export default async function Catalog({ children }: { children: ReactNode }) {
  const handle = (await cookies()).get(accountCookie)?.value ?? "";
  const returning = /^[a-f0-9]{64}$/.test(handle);
  const request = await headers();
  const path = request.get("x-nk-document");
  async function loadView() {
    if (!path) return;
    if (!handle) return "visitor" as const;
    if (
      !returning ||
      request.get("host") !== "novelkioku.com" ||
      process.env.NK_ACCOUNT_SITE !== "https://novelkioku.com" ||
      process.env.VERCEL_ENV !== "production"
    )
      return;
    const service = publication();
    return service ? initialView(service, handle, path) : undefined;
  }
  const [stories, initial] = await Promise.all([
    Promise.resolve()
      .then(() => publication()?.catalog())
      .catch(() => null),
    loadView().catch(() => undefined),
  ]);
  return (
    <div className="nk-catalog">
      <a className="nk-skip nk-link nk-touch-link" href="#content">
        Đến nội dung
      </a>
      <AccountProvider
        stories={stories ?? []}
        returning={returning}
        initial={initial}
      >
        <Header />
        <main id="content" tabIndex={-1}>
          {stories === null && (
            <p role="status">
              Tạm thời không tải được danh mục truyện đã đăng.
            </p>
          )}
          {children}
        </main>
      </AccountProvider>
      <footer>
        <small>NovelKioku · Thư viện tiếng Việt</small>
        <a href="https://github.com/Akai-Sin/NovelKioku">Mã nguồn</a>
        <a href="https://github.com/Akai-Sin/NovelKioku/blob/main/LICENSE">
          AGPL-3.0
        </a>
      </footer>
    </div>
  );
}
