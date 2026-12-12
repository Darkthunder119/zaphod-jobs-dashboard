import type { Metadata } from "next";
import { Newsreader, Public_Sans } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import QueryProvider from "@/providers/query-provider";
import { ThemeProvider } from "@/components/theme-provider";

const publicSans = Public_Sans({
  variable: "--font-public-sans",
  subsets: ["latin"],
});

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Zaphod Jobs",
  description: "The register of your job search",
};

// Runs before hydration so the first paint matches the stored theme. Storage
// and matchMedia access can throw (Safari private mode, blocked storage), so
// every read is guarded: fall back to the OS preference, then to the light
// default, but always set one of the theme classes.
const themeInitScript = `
  (function () {
    var isDark = false;
    try {
      var theme = localStorage.getItem("theme");
      isDark = theme
        ? theme === "dark"
        : window.matchMedia("(prefers-color-scheme: dark)").matches;
    } catch (error) {
      try {
        isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      } catch (matchMediaError) {
        isDark = false;
      }
    }
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.classList.toggle("light", !isDark);
  })();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${publicSans.variable} ${newsreader.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <script>{themeInitScript}</script>
        <ThemeProvider>
          <QueryProvider>{children}</QueryProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
