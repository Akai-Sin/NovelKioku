import GoogleCallback from "./callback";

// Render with the request CSP nonce. Never put a callback in a static document.
export const dynamic = "force-dynamic";

export default function GooglePage() {
  return <GoogleCallback />;
}

export const metadata = { title: "NovelKioku" };
