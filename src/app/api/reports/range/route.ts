import { NextRequest, NextResponse } from "next/server";
import { authorizeApi, can, isAdmin } from "@/lib/permissions";
import { hasFgAccess } from "@/lib/permission-utils";
import { getDashboardRangeData, getReportsRangeData } from "@/lib/reports-data";

export async function GET(request: NextRequest) {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    const user = auth.user;

    if (!hasFgAccess(user)) {
      return NextResponse.json({ status: "error", message: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const scope = (searchParams.get("scope") || "reports").toLowerCase();
    const startDate = searchParams.get("startDate") || "";
    const endDate = searchParams.get("endDate") || "";

    if (!startDate || !endDate) {
      return NextResponse.json(
        { status: "error", message: "Both startDate and endDate are required" },
        { status: 400 }
      );
    }

    // Scope-specific authorization
    if (scope === "reports" && !isAdmin(user) && !can(user, "view_cost_reports") && !can(user, "view_reports")) {
      return NextResponse.json({ status: "error", message: "Forbidden" }, { status: 403 });
    }
    if (scope === "analytics" && !isAdmin(user) && !can(user, "view_analytics") && !can(user, "view_reports")) {
      return NextResponse.json({ status: "error", message: "Forbidden" }, { status: 403 });
    }

    const data =
      scope === "dashboard"
        ? await getDashboardRangeData(user, startDate, endDate)
        : await getReportsRangeData(user, startDate, endDate);

    return NextResponse.json({
      status: "success",
      startDate,
      endDate,
      trips: data.trips,
      requests: data.requests,
    });
  } catch (error: any) {
    console.error("[GET /api/reports/range] Error:", error);
    return NextResponse.json(
      { status: "error", message: error?.message || "Failed to fetch range data" },
      { status: 500 }
    );
  }
}
