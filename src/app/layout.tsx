import type { Metadata } from "next";
import type { ReactNode } from "react";
import { projectIcon } from "@/lib/project";
import "./globals.css";

export const metadata: Metadata = {
  title: "NovelKioku",
  description: "Không gian lưu giữ những câu chuyện.",
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: projectIcon.favicon, type: "image/x-icon", sizes: `${projectIcon.size}x${projectIcon.size}` },
      { url: projectIcon.url, type: "image/png", sizes: `${projectIcon.size}x${projectIcon.size}` },
    ],
    apple: { url: projectIcon.url, sizes: `${projectIcon.size}x${projectIcon.size}` },
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="vi"><body>{children}</body></html>;
}
