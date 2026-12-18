import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { can, isAdmin, hasShuttleAccess } from "@/lib/permission-utils";
import { ShuttleGateClient } from "@/components/shuttle/ShuttleGateClient";

export const dynamic = "force-dynamic";

export default async function ShuttleGatePage() {
  const user = await getSession();
  if (!user) redirect("/login");

  if (!hasShuttleAccess(user) || (!isAdmin(user) && !can(user, "shuttle_gate_capture"))) {
    redirect("/");
  }

  const todayStart = new Date();
  todayStart.setDate(todayStart.getDate() - 2);
  todayStart.setHours(0, 0, 0, 0);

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
      where: {
        ...(!isAdmin(user) && user.shuttleLocationId ? { locationId: user.shuttleLocationId } : {}),
        OR: [
          { status: { not: "COMPLETED" } },
          { visitDate: { gte: todayStart } },
        ],
      },
      orderBy: [{ inTime: "desc" }, { id: "desc" }],
      include: {
        vehicle: { select: { id: true, vehicleNumber: true, vehicleType: true } },
        location: { select: { id: true, code: true, name: true } },
        nextLocation: { select: { id: true, code: true, name: true } },
        securityUser: { select: { id: true, name: true, email: true } },
      },
    }),
  ]);

  return (
    <ShuttleGateClient
      initialVehicles={JSON.parse(JSON.stringify(vehicles))}
      initialPlants={JSON.parse(JSON.stringify(locations))}
      initialLogs={JSON.parse(JSON.stringify(logs))}
      user={user}
    />
  );
}
