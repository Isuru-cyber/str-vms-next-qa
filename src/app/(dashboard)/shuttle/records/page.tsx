import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { can, isAdmin, hasShuttleAccess } from "@/lib/permission-utils";
import { getCurrentColomboMonthRange } from "@/lib/reports-data";
import { ShuttleMonitorClient } from "@/components/shuttle/ShuttleMonitorClient";

export const dynamic = "force-dynamic";

export default async function ShuttleRecordsPage() {
  const user = await getSession();
  if (!user) redirect("/login");

  if (!hasShuttleAccess(user) || (!isAdmin(user) && !can(user, "view_shuttle"))) {
    redirect("/");
  }

  const baseWhere: any = {};
  if (!isAdmin(user) && user.shuttleLocationId) {
    baseWhere.locationId = user.shuttleLocationId;
  }

  const { startDate, endDate } = getCurrentColomboMonthRange();
  const initialMonthWhere = {
    ...baseWhere,
    inTime: {
      gte: new Date(`${startDate}T00:00:00.000+05:30`),
      lte: new Date(`${endDate}T23:59:59.999+05:30`),
    },
  };

  const [vehicles, locations, logs, totalCount, allCount, slas] = await Promise.all([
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
      where: initialMonthWhere,
      orderBy: [{ inTime: "desc" }, { id: "desc" }],
      take: 50,
      include: {
        vehicle: { select: { id: true, vehicleNumber: true, vehicleType: true } },
        location: { select: { id: true, code: true, name: true, expectedTransitMins: true, maxBayMins: true } },
        nextLocation: { select: { id: true, code: true, name: true } },
        securityUser: { select: { id: true, name: true, email: true } },
        auditLogs: {
          orderBy: { changedAt: "desc" },
          include: { changedBy: { select: { id: true, name: true, email: true } } },
        },
      },
    }),
    prisma.shuttleVisitLog.count({ where: initialMonthWhere }),
    prisma.shuttleVisitLog.count({ where: baseWhere }),
    prisma.shuttleTransitSla.findMany(),
  ]);

  return (
    <ShuttleMonitorClient
      initialVehicles={JSON.parse(JSON.stringify(vehicles))}
      initialPlants={JSON.parse(JSON.stringify(locations))}
      initialLogs={JSON.parse(JSON.stringify(logs))}
      initialTotalCount={totalCount}
      initialAllCount={allCount}
      serverPaginated={true}
      initialSlas={JSON.parse(JSON.stringify(slas))}
      canCaptureGate={isAdmin(user) || can(user, "shuttle_gate_capture")}
      defaultTab="sheet"
    />
  );
}
