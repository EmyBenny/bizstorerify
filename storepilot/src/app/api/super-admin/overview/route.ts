import { NextResponse } from "next/server";
import { isAllowedPlatformAdminRole } from "@/lib/security/rbac";
import { getAuthenticatedContext } from "@/modules/auth/service";
import { getSuperAdminOverview } from "@/modules/super-admin/service";

export async function GET() {
  const auth = await getAuthenticatedContext();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (
    !auth.platformAdmin?.isActive ||
    !isAllowedPlatformAdminRole(auth.platformAdmin.role, ["super_admin", "ops", "finance", "support"])
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (auth.platformAdmin.mfaRequired && auth.aal !== "aal2") {
    return NextResponse.json({ error: "Two-factor verification required." }, { status: 403 });
  }

  const overview = await getSuperAdminOverview();
  return NextResponse.json(overview, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
