import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { can, isAdmin, hasShuttleAccess } from "@/lib/permission-utils";
import { ShuttleAnalyticsClient } from "@/components/shuttle/ShuttleAnalyticsClient";

export const dynamic = "force-dynamic";

export default async function ShuttleAnalyticsPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!hasShuttleAccess(user) || (!isAdmin(user) && !can(user, "view_shuttle"))) redirect("/");

  const [vehicles, locations, logs] = await Promise.all([
    prisma.vehicle.findMany({
      where: { active: 1, operationCategory: { code: "SHUTTLE" } },
      orderBy: { vehicleNumber: "asc" },
      select: { id: true, vehicleNumber: true, vehicleType: true },
    }),
    prisma.shuttleLocation.findMany({
      where: { active: 1 },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    prisma.shuttleVisitLog.findMany({
      orderBy: { inTime: "desc" },
      take: 250,
    }),
  ]);

  return (
    <ShuttleAnalyticsClient
      vehicles={JSON.parse(JSON.stringify(vehicles))}
      locations={JSON.parse(JSON.stringify(locations))}
      logs={JSON.parse(JSON.stringify(logs))}
    />
  );
}
