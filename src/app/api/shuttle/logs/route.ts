import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/permissions";
import { can, isAdmin } from "@/lib/permission-utils";

const INCLUDE_RELATIONS = {
  vehicle: { select: { id: true, vehicleNumber: true, vehicleType: true } },
  location: { select: { id: true, code: true, name: true, expectedTransitMins: true, maxBayMins: true } },
  nextLocation: { select: { id: true, code: true, name: true } },
  plant: { select: { id: true, code: true, name: true } },
  nextPlant: { select: { id: true, code: true, name: true } },
  securityUser: { select: { id: true, name: true, email: true } },
  auditLogs: {
    orderBy: { changedAt: "desc" as const },
    include: {
      changedBy: { select: { id: true, name: true, email: true } },
    },
  },
};

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    const user = auth.user;

    if (!isAdmin(user) && !can(user, "view_shuttle") && !can(user, "shuttle_gate_capture")) {
      return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const locationIdParam = searchParams.get("locationId");
    const vehicleIdParam = searchParams.get("vehicleId");
    const dateFromParam = searchParams.get("dateFrom");
    const dateToParam = searchParams.get("dateTo");
    const paginated = searchParams.get("paginated") === "true";
    const exportMode = searchParams.get("exportMode"); // "filtered" | "full"
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const pageSize = Math.min(200, Math.max(10, parseInt(searchParams.get("pageSize") || "50", 10) || 50));

    const baseWhere: any = {};
    if (!isAdmin(user) && user.shuttleLocationId) {
      baseWhere.locationId = user.shuttleLocationId;
    }

    const where: any = { ...baseWhere };
    if (exportMode !== "full") {
      if (isAdmin(user) || !user.shuttleLocationId) {
        if (locationIdParam) where.locationId = Number(locationIdParam);
      }
      if (vehicleIdParam) where.vehicleId = Number(vehicleIdParam);
      if (dateFromParam || dateToParam) {
        const range: any = {};
        if (dateFromParam) range.gte = new Date(`${dateFromParam}T00:00:00.000+05:30`);
        if (dateToParam) range.lte = new Date(`${dateToParam}T23:59:59.999+05:30`);
        where.inTime = range;
      }
    }

    if (exportMode === "filtered" || exportMode === "full") {
      const exportLogs = await prisma.shuttleVisitLog.findMany({
        where: exportMode === "full" ? baseWhere : where,
        orderBy: [{ inTime: "desc" }, { id: "desc" }],
        include: INCLUDE_RELATIONS,
      });
      return NextResponse.json({
        success: true,
        logs: exportLogs,
        totalCount: exportLogs.length,
      });
    }

    if (paginated) {
      const skip = (page - 1) * pageSize;
      const [logs, totalCount, allCount] = await Promise.all([
        prisma.shuttleVisitLog.findMany({
          where,
          orderBy: [{ inTime: "desc" }, { id: "desc" }],
          take: pageSize,
          skip,
          include: INCLUDE_RELATIONS,
        }),
        prisma.shuttleVisitLog.count({ where }),
        prisma.shuttleVisitLog.count({ where: baseWhere }),
      ]);
      return NextResponse.json({
        success: true,
        logs,
        totalCount,
        allCount,
        page,
        pageSize,
      });
    }

    const [vehicles, locations, logs] = await Promise.all([
      prisma.vehicle.findMany({
        where: {
          active: 1,
          operationCategory: { code: "SHUTTLE" },
        },
        orderBy: { vehicleNumber: "asc" },
        select: {
          id: true,
          vehicleNumber: true,
          vehicleType: true,
          vehicleCategory: true,
          status: true,
        },
      }),
      prisma.shuttleLocation.findMany({
        where: { active: 1 },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      }),
      prisma.shuttleVisitLog.findMany({
        where,
        orderBy: [{ inTime: "desc" }, { id: "desc" }],
        take: dateFromParam || dateToParam ? undefined : 250,
        include: INCLUDE_RELATIONS,
      }),
    ]);

    return NextResponse.json({
      success: true,
      vehicles,
      locations,
      logs,
    });
  } catch (err: any) {
    console.error("[GET /api/shuttle/logs] Error:", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to load shuttle logs" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    const user = auth.user;

    if (!isAdmin(user) && !can(user, "shuttle_gate_capture")) {
      return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const items: any[] = Array.isArray(body.events) ? body.events : [body];
    const results: any[] = [];

    for (const item of items) {
      const {
        clientEventId,
        vehicleId,
        locationId,
        plantId,
        recordedAt,
        inTime,
        loadStartTime,
        loadEndTime,
        reloadStartTime,
        reloadEndTime,
        outTime,
        status,
        nextLocationId,
        nextPlantId,
        remarks,
        isOfflineSync,
      } = item;

      const resolvedLocId = !isAdmin(user) && user.shuttleLocationId
        ? user.shuttleLocationId
        : locationId
        ? Number(locationId)
        : null;
      if (!isAdmin(user) && user.shuttleLocationId && locationId && Number(locationId) !== user.shuttleLocationId) {
        return NextResponse.json(
          { success: false, message: "Forbidden: You are locked to your assigned Security Gate point." },
          { status: 403 }
        );
      }
      if (!vehicleId || (!resolvedLocId && !plantId)) {
        return NextResponse.json(
          { success: false, message: "Vehicle and Delivery Point are required." },
          { status: 400 }
        );
      }

      if (clientEventId) {
        const existing = await prisma.shuttleVisitLog.findUnique({
          where: { clientEventId: String(clientEventId) },
          include: INCLUDE_RELATIONS,
        });
        if (existing) {
          const updateData: any = {};
          if (loadStartTime && !existing.loadStartTime) updateData.loadStartTime = new Date(loadStartTime);
          if (loadEndTime && !existing.loadEndTime) updateData.loadEndTime = new Date(loadEndTime);
          if (reloadStartTime && !existing.reloadStartTime) updateData.reloadStartTime = new Date(reloadStartTime);
          if (reloadEndTime && !existing.reloadEndTime) updateData.reloadEndTime = new Date(reloadEndTime);
          if (outTime && !existing.outTime) updateData.outTime = new Date(outTime);
          if (status && status !== existing.status) updateData.status = status;
          if (nextLocationId && !existing.nextLocationId) updateData.nextLocationId = Number(nextLocationId);
          if (remarks && !existing.remarks) updateData.remarks = String(remarks).trim();

          if (Object.keys(updateData).length > 0) {
            const updated = await prisma.shuttleVisitLog.update({
              where: { id: existing.id },
              data: { ...updateData, syncedAt: new Date() },
              include: INCLUDE_RELATIONS,
            });
            results.push(updated);
          } else {
            results.push(existing);
          }
          continue;
        }
      }

      const effectiveInTime = inTime
        ? new Date(inTime)
        : recordedAt
        ? new Date(recordedAt)
        : new Date();
      const colomboDateStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Colombo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(effectiveInTime);
      const visitDate = new Date(`${colomboDateStr}T00:00:00.000Z`);

      const created = await prisma.shuttleVisitLog.create({
        data: {
          clientEventId: clientEventId ? String(clientEventId) : null,
          vehicleId: Number(vehicleId),
          locationId: resolvedLocId,
          plantId: plantId ? Number(plantId) : null,
          securityUserId: user.id,
          visitDate,
          inTime: effectiveInTime,
          loadStartTime: loadStartTime ? new Date(loadStartTime) : null,
          loadEndTime: loadEndTime ? new Date(loadEndTime) : null,
          reloadStartTime: reloadStartTime ? new Date(reloadStartTime) : null,
          reloadEndTime: reloadEndTime ? new Date(reloadEndTime) : null,
          outTime: outTime ? new Date(outTime) : null,
          status: status || (outTime ? "COMPLETED" : "AT_GATE_IN"),
          nextLocationId: nextLocationId ? Number(nextLocationId) : null,
          nextPlantId: nextPlantId ? Number(nextPlantId) : null,
          remarks: remarks ? String(remarks).trim() : null,
          syncedAt: new Date(),
          auditLogs: {
            create: {
              action: isOfflineSync ? "OFFLINE_SYNC" : "CREATE",
              fieldChanged: "inTime",
              oldValue: null,
              newValue: effectiveInTime.toISOString(),
              reason: isOfflineSync ? "Offline gate entry synced" : "Initial gate IN",
              changedById: user.id,
            },
          },
        },
        include: INCLUDE_RELATIONS,
      });

      results.push(created);
    }

    return NextResponse.json({
      success: true,
      log: results[0],
      logs: results,
    });
  } catch (err: any) {
    console.error("[POST /api/shuttle/logs] Error:", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to save shuttle log" },
      { status: 500 }
    );
  }
}
