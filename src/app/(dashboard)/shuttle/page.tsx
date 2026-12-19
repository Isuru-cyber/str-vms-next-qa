import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { can, isAdmin, hasShuttleAccess } from "@/lib/permission-utils";
import { ShuttleMonitorClient } from "@/components/shuttle/ShuttleMonitorClient";

export const dynamic = "force-dynamic";

export default async function ShuttleMonitorPage() {
  const user = await getSession();
  if (!user) redirect("/login");

  if (!hasShuttleAccess(user) || (!isAdmin(user) && !can(user, "view_shuttle"))) {
    if (hasShuttleAccess(user) && can(user, "shuttle_gate_capture")) {
      redirect("/shuttle/gate");
    }
    redirect("/");
  }

  const [vehicles, locations, logs, slas] = await Promise.all([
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
      orderBy: [{ inTime: "desc" }, { id: "desc" }],
      take: 250,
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
    prisma.shuttleTransitSla.findMany(),
  ]);

  return (
    <ShuttleMonitorClient
      initialVehicles={JSON.parse(JSON.stringify(vehicles))}
      initialPlants={JSON.parse(JSON.stringify(locations))}
      initialLogs={JSON.parse(JSON.stringify(logs))}
      initialSlas={JSON.parse(JSON.stringify(slas))}
      canCaptureGate={isAdmin(user) || can(user, "shuttle_gate_capture")}
      defaultTab="monitor"
    />
  );
}
