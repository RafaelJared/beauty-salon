import { NextRequest, NextResponse } from "next/server";
import { adminAuthConfigured, isAdminRequest } from "@/lib/security/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return NextResponse.json(
    { authenticated: isAdminRequest(req), configured: adminAuthConfigured() },
    { headers: { "Cache-Control": "no-store" } }
  );
}
