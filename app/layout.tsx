import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.wewanttransparency.com"),
  title: {
    default: "Full Transparency",
    template: "%s · Full Transparency",
  },
  description: "Search federal legislation in plain English and see how Congress voted.",
  alternates: {
    canonical: "/",
  },
  other: {
    "google-adsense-account": "ca-pub-7924391615504859",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7924391615504859"
          crossOrigin="anonymous"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
