import { redirect } from "next/navigation";

export default function LegacyDomainsEmailRedirectPage() {
  redirect("/dashboard/settings/domains");
}
