import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import { Suspense, type ReactNode } from "react";

import { UserThemeClientSync } from "@/components/user-theme-client-sync";
import { getCurrentUser } from "@/lib/auth";
import { buildAccentStyleText, DEFAULT_FAVORITE_COLOR } from "@/lib/theme-colors";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-be-vietnam",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PPTMass",
  description: "Trình chiếu Thánh Lễ là việc nhỏ",
  icons: {
    icon: [{ url: "/api/favicon", type: "image/svg+xml" }],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" className={`${beVietnamPro.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <Suspense fallback={null}>
          <UserThemeStyle />
        </Suspense>
        {children}
      </body>
    </html>
  );
}

async function UserThemeStyle() {
  const user = await getCurrentUser();
  const favoriteColor = user?.favoriteColor ?? DEFAULT_FAVORITE_COLOR;
  const cssVariables = buildAccentStyleText(favoriteColor);

  return (
    <>
      <style id="pptmass-user-accent">{`:root,:host{${cssVariables}}`}</style>
      <UserThemeClientSync favoriteColor={favoriteColor} userId={user?.id ?? null} />
    </>
  );
}
