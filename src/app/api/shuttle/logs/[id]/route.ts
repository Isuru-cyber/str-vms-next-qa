import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/permissions";
import { can, isAdmin } from "@/lib/permission-utils";

const EDIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    const user = auth.user;

    if (!isAdmin(user) && !can(user, "shuttle_gate_capture")) {
      return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    }

    const { id } = await context.params;
    const visitId = Number(id);
    if (!visitId || isNaN(visitId)) {
      return NextResponse.json({ success: false, message: "Invalid visit ID" }, { status: 400 });
    }

    const existing = await prisma.shuttleVisitLog.findUnique({
      where: { id: visitId },
    });
    if (!existing) {
      return NextResponse.json({ success: false, message: "Shuttle log not found" }, { status: 404 });
    }

    // Server-side Gate Location Lock check for non-admin security gate officers
    if (!isAdmin(user) && user.shuttleLocationId && existing.locationId !== user.shuttleLocationId) {
      return NextResponse.json(
        { success: false, message: "Forbidden: You can only modify logs for your assigned Security Gate point." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { mode } = body;

    if (mode === "UNDO_STAGE") {
      if (existing.outTime || existing.status === "COMPLETED") {
        return NextResponse.json(
          { success: false, message: "Cannot undo stage on a completed visit." },
          { status: 400 }
        );
      }
      if (!isAdmin(user) && Date.now() - new Date(existing.createdAt).getTime() > EDIT_WINDOW_MS) {
        return NextResponse.json(
          { success: false, message: "Undo window expired (15-minute limit)." },
          { status: 400 }
        );
      }
      const updateData: any = {};
      let fieldChanged = "";
      let oldValue: string | null = null;

      if (existing.reloadEndTime) {
        fieldChanged = "reloadEndTime";
        oldValue = existing.reloadEndTime.toISOString();
        updateData.reloadEndTime = null;
        updateData.status = "RELOADING";
      } else if (existing.reloadStartTime) {
        fieldChanged = "reloadStartTime";
        oldValue = existing.reloadStartTime.toISOString();
        updateData.reloadStartTime = null;
        updateData.status = "LOADED";
      } else if (existing.loadEndTime) {
        fieldChanged = "loadEndTime";
        oldValue = existing.loadEndTime.toISOString();
        updateData.loadEndTime = null;
        updateData.status = "LOADING";
      } else if (existing.loadStartTime) {
        fieldChanged = "loadStartTime";
        oldValue = existing.loadStartTime.toISOString();
        updateData.loadStartTime = null;
        updateData.status = "AT_GATE_IN";
      } else {
        return NextResponse.json({ success: false, message: "No stage to undo." }, { status: 400 });
      }

      const updated = await prisma.shuttleVisitLog.update({
        where: { id: visitId },
        data: {
          ...updateData,
          auditLogs: {
            create: {
              action: "UNDO_STAGE",
              fieldChanged,
              oldValue,
              newValue: null,
              reason: "Quick undo by security officer",
              changedById: user.id,
            },
          },
        },
        include: {
          vehicle: { select: { id: true, vehicleNumber: true, vehicleType: true } },
          location: { select: { id: true, code: true, name: true, expectedTransitMins: true, maxBayMins: true } },
          nextLocation: { select: { id: true, code: true, name: true } },
          plant: { select: { id: true, code: true, name: true } },
          nextPlant: { select: { id: true, code: true, name: true } },
          securityUser: { select: { id: true, name: true, email: true } },
          auditLogs: {
            orderBy: { changedAt: "desc" },
            include: { changedBy: { select: { id: true, name: true, email: true } } },
          },
        },
      });

      return NextResponse.json({ success: true, log: updated });
    }

    if (mode === "STAGE") {
      if (existing.outTime || existing.status === "COMPLETED") {
        return NextResponse.json(
          { success: false, message: "This visit is already COMPLETED and cannot be staged again." },
          { status: 400 }
        );
      }
      const { stage, recordedAt, nextPlantId, remarks, isOfflineSync } = body;
      const eventTime = recordedAt ? new Date(recordedAt) : new Date();
      const updateData: any = { syncedAt: new Date() };
      let fieldChanged = "";
      let oldValue: string | null = null;

      switch (stage) {
        case "LOAD_START":
          fieldChanged = "loadStartTime";
          oldValue = existing.loadStartTime?.toISOString() ?? null;
          updateData.loadStartTime = eventTime;
          updateData.status = "LOADING";
          break;
        case "LOAD_END":
          if (!existing.loadStartTime) {
            return NextResponse.json(
              { success: false, message: "Load / Unload must be started before ending." },
              { status: 400 }
            );
          }
          fieldChanged = "loadEndTime";
          oldValue = existing.loadEndTime?.toISOString() ?? null;
          updateData.loadEndTime = eventTime;
          updateData.status = "LOADED";
          break;
        case "RELOAD_START":
          if (!existing.loadEndTime) {
            return NextResponse.json(
              { success: false, message: "Load / Unload must be completed before Reloading." },
              { status: 400 }
            );
          }
          fieldChanged = "reloadStartTime";
          oldValue = existing.reloadStartTime?.toISOString() ?? null;
          updateData.reloadStartTime = eventTime;
          updateData.status = "RELOADING";
          break;
        case "RELOAD_END":
          if (!existing.reloadStartTime) {
            return NextResponse.json(
              { success: false, message: "Reloading must be started before ending." },
              { status: 400 }
            );
          }
          fieldChanged = "reloadEndTime";
          oldValue = existing.reloadEndTime?.toISOString() ?? null;
          updateData.reloadEndTime = eventTime;
          updateData.status = "RELOADED";
          break;
        case "OUT":
          if (!existing.loadEndTime) {
            return NextResponse.json(
              { success: false, message: "Cannot mark Gate OUT before Load / Unload is completed." },
              { status: 400 }
            );
          }
          if (existing.reloadStartTime && !existing.reloadEndTime) {
            return NextResponse.json(
              { success: false, message: "Cannot mark Gate OUT while Reloading is still in progress." },
              { status: 400 }
            );
          }
          fieldChanged = "outTime";
          oldValue = existing.outTime?.toISOString() ?? null;
          updateData.outTime = eventTime;
          updateData.status = "COMPLETED";
          break;
        default:
          return NextResponse.json({ success: false, message: "Invalid stage" }, { status: 400 });
      }

      if (remarks !== undefined && String(remarks).trim() !== "") {
        updateData.remarks = String(remarks).trim();
      }

      const updated = await prisma.shuttleVisitLog.update({
        where: { id: visitId },
        data: {
          ...updateData,
          auditLogs: {
            create: {
              action: isOfflineSync ? "OFFLINE_SYNC" : "STAGE_UPDATE",
              fieldChanged,
              oldValue,
              newValue: eventTime.toISOString(),
              reason: remarks ? String(remarks).trim() : `Stage: ${stage}`,
              changedById: user.id,
            },
          },
        },
        include: {
          vehicle: { select: { id: true, vehicleNumber: true, vehicleType: true } },
          location: { select: { id: true, code: true, name: true, expectedTransitMins: true, maxBayMins: true } },
          nextLocation: { select: { id: true, code: true, name: true } },
          plant: { select: { id: true, code: true, name: true } },
          nextPlant: { select: { id: true, code: true, name: true } },
          securityUser: { select: { id: true, name: true, email: true } },
          auditLogs: {
            orderBy: { changedAt: "desc" },
            include: { changedBy: { select: { id: true, name: true, email: true } } },
          },
        },
      });

      return NextResponse.json({ success: true, log: updated });
    }

    // Mode: EDIT (15-minute correction window + mandatory reason)
    const isUserAdmin = isAdmin(user);
    const elapsedMs = Date.now() - new Date(existing.createdAt).getTime();
    if (!isUserAdmin && elapsedMs > EDIT_WINDOW_MS) {
      return NextResponse.json(
        {
          success: false,
          message: "15-minute edit window has expired. Please contact Admin / Super Admin.",
        },
        { status: 403 }
      );
    }

    const reason = String(body.reason || "").trim();
    if (!reason) {
      return NextResponse.json(
        { success: false, message: "Edit reason is mandatory." },
        { status: 400 }
      );
    }

    const updateData: any = {};
    const auditEntries: any[] = [];
    const actionName = isUserAdmin && elapsedMs > EDIT_WINDOW_MS ? "ADMIN_EDIT" : "EDIT_15M";

    const timeFields = [
      "inTime",
      "loadStartTime",
      "loadEndTime",
      "reloadStartTime",
      "reloadEndTime",
      "outTime",
    ] as const;

    for (const field of timeFields) {
      if (body[field] !== undefined) {
        const newDate = body[field] ? new Date(body[field]) : null;
        const oldIso = existing[field] ? new Date(existing[field]!).toISOString() : null;
        const newIso = newDate && !isNaN(newDate.getTime()) ? newDate.toISOString() : null;
        if (oldIso !== newIso) {
          updateData[field] = newDate;
          auditEntries.push({
            action: actionName,
            fieldChanged: field,
            oldValue: oldIso,
            newValue: newIso,
            reason,
            changedById: user.id,
          });
        }
      }
    }

    if (body.vehicleId !== undefined && Number(body.vehicleId) !== existing.vehicleId) {
      auditEntries.push({
        action: actionName,
        fieldChanged: "vehicleId",
        oldValue: String(existing.vehicleId),
        newValue: String(body.vehicleId),
        reason,
        changedById: user.id,
      });
      updateData.vehicleId = Number(body.vehicleId);
    }

    if (body.nextPlantId !== undefined) {
      const nextP = body.nextPlantId ? Number(body.nextPlantId) : null;
      if (nextP !== existing.nextPlantId) {
        auditEntries.push({
          action: actionName,
          fieldChanged: "nextPlantId",
          oldValue: existing.nextPlantId ? String(existing.nextPlantId) : null,
          newValue: nextP ? String(nextP) : null,
          reason,
          changedById: user.id,
        });
        updateData.nextPlantId = nextP;
      }
    }

    if (body.remarks !== undefined) {
      const newRem = body.remarks ? String(body.remarks).trim() : null;
      if (newRem !== existing.remarks) {
        auditEntries.push({
          action: actionName,
          fieldChanged: "remarks",
          oldValue: existing.remarks,
          newValue: newRem,
          reason,
          changedById: user.id,
        });
        updateData.remarks = newRem;
      }
    }

    // Recompute status based on timestamps if outTime was added/removed
    const finalOut = updateData.outTime !== undefined ? updateData.outTime : existing.outTime;
    const finalReloadEnd = updateData.reloadEndTime !== undefined ? updateData.reloadEndTime : existing.reloadEndTime;
    const finalReloadStart = updateData.reloadStartTime !== undefined ? updateData.reloadStartTime : existing.reloadStartTime;
    const finalLoadEnd = updateData.loadEndTime !== undefined ? updateData.loadEndTime : existing.loadEndTime;
    const finalLoadStart = updateData.loadStartTime !== undefined ? updateData.loadStartTime : existing.loadStartTime;

    if (finalOut) updateData.status = "COMPLETED";
    else if (finalReloadEnd) updateData.status = "RELOADED";
    else if (finalReloadStart) updateData.status = "RELOADING";
    else if (finalLoadEnd) updateData.status = "LOADED";
    else if (finalLoadStart) updateData.status = "LOADING";
    else updateData.status = "AT_GATE_IN";

    if (auditEntries.length === 0) {
      return NextResponse.json({ success: true, log: existing, message: "No changes detected." });
    }

    const updated = await prisma.shuttleVisitLog.update({
      where: { id: visitId },
      data: {
        ...updateData,
        auditLogs: {
          create: auditEntries,
        },
      },
      include: {
        vehicle: { select: { id: true, vehicleNumber: true, vehicleType: true } },
        location: { select: { id: true, code: true, name: true, expectedTransitMins: true, maxBayMins: true } },
        nextLocation: { select: { id: true, code: true, name: true } },
        plant: { select: { id: true, code: true, name: true } },
        nextPlant: { select: { id: true, code: true, name: true } },
        securityUser: { select: { id: true, name: true, email: true } },
        auditLogs: {
          orderBy: { changedAt: "desc" },
          include: { changedBy: { select: { id: true, name: true, email: true } } },
        },
      },
    });

    return NextResponse.json({ success: true, log: updated });
  } catch (err: any) {
    console.error("[PATCH /api/shuttle/logs/[id]] Error:", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to update shuttle log" },
      { status: 500 }
    );
  }
}
