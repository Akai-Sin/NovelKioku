import { publication } from "@/infrastructure/publication";
import type { ReactNode } from "react";
import { Header } from "./header";
import "./catalog.css";
import { AccountProvider } from "./account";

export const dynamic = "force-dynamic";

export default async function Catalog({ children }: { children: ReactNode }) {
  const stories = await Promise.resolve()
    .then(() => publication()?.catalog())
    .catch(() => null);
  return (
    <div className="nk-catalog">
      <a className="nk-skip nk-link nk-touch-link" href="#content">
        Đến nội dung
      </a>
      <AccountProvider stories={stories ?? []}>
        <Header />
        <main id="content" tabIndex={-1}>
          {stories === null && (
            <p role="status">
              Tạm thời không tải được danh mục truyện thành viên.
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
