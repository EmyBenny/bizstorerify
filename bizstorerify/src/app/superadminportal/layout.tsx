import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Super Admin Portal — Bizstorerify",
  description: "Platform overview, merchants, plans, SaaS financials, and governance console for Bizstorerify.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function SuperAdminPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
