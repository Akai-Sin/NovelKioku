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
  // Only a verified, private document may include the initial shelf.
  const libraryDocument =
    returning &&
    request.get("x-nk-library-document") === "1" &&
    request.get("host") === "novelkioku.com" &&
    process.env.NK_ACCOUNT_SITE === "https://novelkioku.com" &&
    process.env.VERCEL_ENV === "production";
  const [stories, initial] = await Promise.all([
    Promise.resolve()
      .then(() => publication()?.catalog())
      .catch(() => null),
    libraryDocument
      ? Promise.resolve()
          .then(() => publication()?.library(handle))
          .catch(() => undefined)
      : undefined,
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
