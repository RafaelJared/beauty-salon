import { NextRequest } from "next/server";
import { IDLE_MINUTES, currentStaff, mfaSetupRequired, totpAvailable } from "@/lib/auth";
import { json, serverError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = await currentStaff(req);
    if (!s) return json({ authenticated: false });
    return json({
      authenticated: true,
      user: { username: s.username, display_name: s.display_name, email: s.email, role: s.role,
              professional_id: s.professional_id, mfa: s.totp_enabled },
      mfa_setup_required: mfaSetupRequired(s),
      mfa_available: totpAvailable(),
      idle_minutes: IDLE_MINUTES,
    });
  } catch (e) {
    return serverError("auth/me", e);
  }
}
