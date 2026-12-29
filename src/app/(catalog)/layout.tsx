import { probeRuntime } from "@/infrastructure/runtime-inventory";
import Link from "next/link";
import { sourceUrl } from "@/lib/project";
import { initialView } from "./initial-view";
import { publication } from "@/infrastructure/publication";
import type { ReactNode } from "react";
import { cookies, headers } from "next/headers";
import { accountCookie } from "@/app/account-cookie";
import { AccountProvider } from "./account";
import { Header } from "./header";
import { ReaderPreference } from "./reader-preference";
import { sizeCookie, validSize } from "./reader-size";
import { books } from "./books";
import { positionPrefix } from "./reading-position";
import "./catalog.css";

// Run before streamed chapter HTML can paint. Only fixed script text is emitted.
// Clear the guard even if hydration fails, so the server text stays readable.
const prepareReader = `try {
  const script = document.currentScript;
  const scope=script.dataset.scope || "";
  const parts = location.pathname.split("/");
  if (location.pathname === "/" && !script.hasAttribute("data-anchor")) {
    const catalog = JSON.parse(script.dataset.catalog || "[]");
    if (catalog.some(([id,count]) => {
      const mark = JSON.parse(localStorage.getItem("${positionPrefix}" + scope + "/novel/" + id) || "null");
      return mark && mark.chapter > 0 && (id >= 10001 || mark.chapter <= count) && !(mark.end && mark.chapter === count);
    })) script.dataset.recent = "";
  }
  if (parts[1] === "novel") {
    const saved = JSON.parse(script.dataset.anchor ?? (localStorage.getItem("${positionPrefix}" + scope + "/novel/" + parts[2]) || "null"));
    if (saved && parts[3] === "chapter" && saved.y > 0 && (saved.chapter === Number(parts[4]) || new URLSearchParams(location.search).get("cid") === String(saved.key))) {
      history.scrollRestoration = "manual";
      script.dataset.restore = "";
      const reveal = () => script.removeAttribute("data-restore");
      setTimeout(reveal, 4000);
      // On an unchanged layout the server HTML can resume before hydration.
      function resumeFrame() {
        if (!script.hasAttribute("data-restore")) return;
        const body = document.querySelector("[data-reading-key]");
        if (!body || !document.querySelector(".nk-catalog footer")) {
          requestAnimationFrame(resumeFrame);
          return;
        }
        if (Number(body.dataset.readingKey) === saved.key &&
            body.offsetWidth === saved.width && body.offsetHeight === saved.height &&
            Math.round(body.getBoundingClientRect().top + scrollY) === saved.start &&
            Number.isSafeInteger(saved.y)) {
          scrollTo(0, saved.y);
          script.dataset.restored = location.pathname;
          reveal();
        }
      }
      requestAnimationFrame(resumeFrame);
    }
    if (saved && parts.length === 3) script.dataset.resume = "";
  }
} catch { }`;

export const dynamic = "force-dynamic";

export default async function Catalog({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const handle = jar.get(accountCookie)?.value ?? "";
  const returning = /^[a-f0-9]{64}$/.test(handle);
  const request = await headers();
  probeRuntime("page", request);
  const path = request.get("x-nk-document");
  async function loadView() {
    if (!path) return;
    if (!handle) return { initial: "visitor" as const, portrait: undefined };
    if (
      !returning ||
      request.get("host") !== "novelkioku.com" ||
      process.env.NK_ACCOUNT_SITE !== "https://novelkioku.com" ||
      process.env.VERCEL_ENV !== "production"
    )
      return;
    const service = publication();
    if (!service) return;
    if (path === "/account" || path === "/setting")
      return {
        initial: await initialView(service, handle, path),
        portrait: undefined,
      };
    const [view, profile] = await Promise.all([
      initialView(service, handle, path),
      service.profile(handle).catch(() => undefined),
    ]);
    return {
      initial: view && profile ? { ...view, profile } : view,
      portrait:
        !view && profile
          ? { displayName: profile.displayName, avatar: profile.avatar }
          : undefined,
    };
  }
  const readerSession = /^r_[a-f0-9]{64}$/.test(handle);
  const [stories, state, reading, personal] = await Promise.all([
    Promise.resolve()
      .then(() => publication()?.catalog())
      .catch(() => null),
    loadView().catch(() => undefined),
    path &&
    (returning || readerSession) &&
    request.get("host") === "novelkioku.com" &&
    process.env.NK_ACCOUNT_SITE === "https://novelkioku.com"
      ? publication()
          ?.reading(handle)
          .catch(() => undefined)
      : undefined,
    path &&
    (returning || readerSession) &&
    request.get("host") === "novelkioku.com" &&
    process.env.VERCEL_ENV === "production" &&
    process.env.NK_ACCOUNT_SITE === "https://novelkioku.com"
      ? publication()
          ?.personal(handle)
          .catch(() => undefined)
      : undefined,
  ]);
  return (
    <div className="nk-catalog">
      <script
        id="nk-reading-init"
        data-scope={personal?.scope}
        data-catalog={
          !returning && path === "/"
            ? JSON.stringify([
                ...books.map((b) => [b.id, b.chapters.length]),
                ...(stories ?? []).map((b) => [b.id, b.count]),
              ])
            : undefined
        }
        data-anchor={
          returning ||
          (personal?.reader &&
            (path === "/" || reading?.[path?.split("/")[2] ?? ""]))
            ? JSON.stringify(
                reading?.[path?.split("/")[2] ?? ""]?.value ?? null,
              )
            : undefined
        }
        nonce={request.get("x-nonce") ?? undefined}
        suppressHydrationWarning
      >
        {prepareReader}
      </script>
      <a className="nk-skip nk-link nk-touch-link" href="#content">
        Đến nội dung
      </a>
      <AccountProvider
        stories={stories === undefined ? [] : stories}
        returning={returning}
        initial={state?.initial}
        personal={
          personal?.reader && reading ? { ...personal, reading } : personal
        }
      >
        <Header fallback={state?.portrait} />
        <main id="content" tabIndex={-1}>
          {stories === null && (
            <p role="status">
              Tạm thời không tải được danh mục truyện đã đăng.
            </p>
          )}
          <ReaderPreference
            snapshot={returning ? reading : undefined}
            initial={validSize(jar.get(sizeCookie)?.value)}
          >
            {children}
          </ReaderPreference>
        </main>
      </AccountProvider>
      <footer>
        <small>NovelKioku · Thư viện tiếng Việt</small>
        <Link href="/privacy" prefetch={false}>Quyền riêng tư</Link>
        <a href={sourceUrl(process.env.VERCEL_GIT_COMMIT_SHA)}>Mã nguồn</a>
        <a href="https://github.com/Akai-Sin/NovelKioku/blob/main/LICENSE">
          AGPL-3.0
        </a>
      </footer>
    </div>
  );
}
