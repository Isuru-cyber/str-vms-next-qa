import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/permissions";
import { isAdmin } from "@/lib/permission-utils";
import * as XLSX from "xlsx";

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    if (!isAdmin(auth.user)) {
      return NextResponse.json({ success: false, message: "Admin access required" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const format = searchParams.get("format") || "json";

    const [locations, settings, visitLogs, auditLogs] = await Promise.all([
      prisma.shuttleLocation.findMany({ orderBy: { id: "asc" } }),
      prisma.shuttleSetting.findMany({ orderBy: { id: "asc" } }),
      prisma.shuttleVisitLog.findMany({
        orderBy: { id: "asc" },
        include: {
          vehicle: { select: { vehicleNumber: true } },
          location: { select: { code: true, name: true } },
          nextLocation: { select: { code: true, name: true } },
          securityUser: { select: { name: true, email: true } },
        },
      }),
      prisma.shuttleAuditLog.findMany({
        orderBy: { id: "asc" },
        include: { changedBy: { select: { name: true, email: true } } },
      }),
    ]);

    const dateStr = new Date().toISOString().slice(0, 10);

    if (format === "xlsx") {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(locations), "Shuttle Locations");
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          visitLogs.map((v) => ({
            ID: v.id,
            Vehicle: v.vehicle?.vehicleNumber,
            Point: v.location?.name,
            Status: v.status,
            IN: v.inTime?.toISOString() || "",
            LoadStart: v.loadStartTime?.toISOString() || "",
            LoadEnd: v.loadEndTime?.toISOString() || "",
            ReloadStart: v.reloadStartTime?.toISOString() || "",
            ReloadEnd: v.reloadEndTime?.toISOString() || "",
            OUT: v.outTime?.toISOString() || "",
            NextPoint: v.nextLocation?.code || "",
            Remarks: v.remarks || "",
            SecurityUser: v.securityUser?.name || "",
          }))
        ),
        "Shuttle Visit Logs"
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          auditLogs.map((a) => ({
            ID: a.id,
            VisitID: a.visitLogId,
            Action: a.action,
            Field: a.fieldChanged || "",
            OldValue: a.oldValue || "",
            NewValue: a.newValue || "",
            Reason: a.reason || "",
            ChangedBy: a.changedBy?.name || "",
            ChangedAt: a.changedAt.toISOString(),
          }))
        ),
        "Shuttle Audit Logs"
      );
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(settings), "Shuttle Settings");

      const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
      return new NextResponse(buf, {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="shuttle-module-backup-${dateStr}.xlsx"`,
        },
      });
    }

    const payload = {
      module: "STR-VMS-SHUTTLE-OPERATION",
      exportedAt: new Date().toISOString(),
      tables: {
        shuttle_locations: locations,
        shuttle_settings: settings,
        shuttle_visit_logs: visitLogs,
        shuttle_audit_logs: auditLogs,
      },
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="shuttle-module-backup-${dateStr}.json"`,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message }, { status: 500 });
  }
}
