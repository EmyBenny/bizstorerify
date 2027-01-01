import type { Metadata } from "next";
import { isSupabaseConfigured } from "@/config/env";
import { PreviewHubClient } from "./preview-hub-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Interactive Merchant Preview — Bizstorerify",
  description:
    "Preview the Bizstorerify merchant dashboard, onboarding, storefront link, profile, business settings, and support center directly inside AI Studio.",
  robots: { index: false, follow: false },
};

export default function PreviewPage() {
  return <PreviewHubClient supabaseConfigured={isSupabaseConfigured()} />;
}
