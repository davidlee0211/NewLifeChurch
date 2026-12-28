import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = { themeColor: "#4a2f36", width: "device-width", initialScale: 1 };
export const metadata: Metadata = {
  metadataBase: new URL("https://modoosunday.com"),
  title: "빛의 왕국 원정대",
  description: "말씀으로 자라는 주일학교 모험",
  manifest: "/manifest.json",
  icons: { icon: [{ url: "/favicon-16x16.png", sizes: "16x16" }, { url: "/favicon-32x32.png", sizes: "32x32" }], apple: "/apple-touch-icon.png" },
  openGraph: { type: "website", locale: "ko_KR", url: "https://modoosunday.com", title: "빛의 왕국 원정대", description: "말씀으로 자라는 주일학교 모험" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jua&family=Noto+Sans+KR:wght@400;700&display=swap" />
      </head>
      <body>
        {children}
        {/* 투구를 쓴 머리카락을 자르는 틀. 캐릭터 그림이 함께 쓴다. */}
        <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true"><clipPath id="uh"><path d="M0 78H240V280H0z" /></clipPath></svg>
      </body>
    </html>
  );
}
