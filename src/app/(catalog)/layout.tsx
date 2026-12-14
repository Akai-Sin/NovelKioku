import type { ReactNode } from "react";
import { Header } from "./header";
import "./catalog.css";
import { AccountProvider } from "./account";

export const dynamic = "force-dynamic";

export default function Catalog({ children }: { children: ReactNode }) {
  return (
    <div className="nk-catalog">
      <a className="nk-skip nk-link nk-touch-link" href="#content">
        Đến nội dung
      </a>
      <AccountProvider>
        <Header />
        <main id="content" tabIndex={-1}>
          {children}
        </main>
      </AccountProvider>
      <footer>
        <small>NovelKioku · Truyện mẫu</small>
        <a href="https://github.com/Akai-Sin/NovelKioku">Mã nguồn</a>
        <a href="https://github.com/Akai-Sin/NovelKioku/blob/main/LICENSE">
          AGPL-3.0
        </a>
      </footer>
    </div>
  );
}
