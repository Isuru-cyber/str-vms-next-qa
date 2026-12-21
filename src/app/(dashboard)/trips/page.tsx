import React from "react";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { isAdmin, can } from "@/lib/permissions";
import { hasFgAccess, hasShuttleAccess } from "@/lib/permission-utils";
import { redirect } from "next/navigation";
import { TripsRegistry } from "@/components/trips/TripsRegistry";
import { getTripLockConfig } from "@/lib/trip-locks";
import { getCurrentColomboMonthRange } from "@/lib/reports-data";

export const dynamic = "force-dynamic";

export default async function TripsPage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }
  if (!hasFgAccess(user)) {
    redirect(hasShuttleAccess(user) ? "/shuttle/gate" : "/login");
  }
  if (!can(user, "view_trips")) {
    redirect("/");
  }

  const baseWhere: any = {};
  if (!isAdmin(user)) {
    if (!user.plantIds || user.plantIds.length === 0) {
      baseWhere.id = -1;
    } else {
      baseWhere.tripRequests = {
        some: {
          request: {
            plantId: { in: user.plantIds },
          },
        },
      };
    }
  }

  const { startDate, endDate } = getCurrentColomboMonthRange();
  const initialMonthWhere: any = {
    ...baseWhere,
    createdAt: {
      gte: new Date(`${startDate}T00:00:00.000+05:30`),
      lte: new Date(`${endDate}T23:59:59.999+05:30`),
    },
  };

  let trips: any[] = [];
  let totalCount = 0;
  let allocatedCount = 0;
  let completedCount = 0;
  let allCount = 0;
  let plantCodes: string[] = [];

  try {
    const [dbTrips, dbTotal, dbAllocated, dbCompleted, dbAll, dbPlants] = await Promise.all([
      prisma.deliveryTrip.findMany({
        where: initialMonthWhere,
        take: 50,
        orderBy: { id: "desc" },
        include: {
          vehicle: true,
          driver: true,
          route: true,
          tripRequests: {
            include: {
              request: {
                include: {
                  plant: true,
                  fromLocation: true,
                  toLocation: true,
                },
              },
            },
            orderBy: { loadingSequence: "asc" },
          },
        },
      }),
      prisma.deliveryTrip.count({ where: initialMonthWhere }),
      prisma.deliveryTrip.count({
        where: { ...initialMonthWhere, status: { in: ["ASSIGNED", "ALLOCATED"] } },
      }),
      prisma.deliveryTrip.count({
        where: { ...initialMonthWhere, status: { in: ["COMPLETED", "RECONCILED", "FINALIZED", "CLOSED"] } },
      }),
      prisma.deliveryTrip.count({ where: baseWhere }),
      prisma.plant.findMany({
        where: !isAdmin(user) && user.plantIds?.length ? { id: { in: user.plantIds } } : {},
        select: { code: true },
        orderBy: { sortOrder: "asc" },
      }),
    ]);

    trips = JSON.parse(JSON.stringify(dbTrips));
    totalCount = dbTotal;
    allocatedCount = dbAllocated;
    completedCount = dbCompleted;
    allCount = dbAll;
    plantCodes = dbPlants.map((p) => p.code);
  } catch (error) {
    console.error("Error loading delivery trips:", error);
  }

  const canEnterOdometer = can(user, "enter_odometer") || isAdmin(user);
  const canReopenTrip = can(user, "reopen_trips") || isAdmin(user);
  const tripLockConfig = await getTripLockConfig();

  return (
    <TripsRegistry
      initialTrips={trips}
      initialTotalCount={totalCount}
      initialAllocatedCount={allocatedCount}
      initialCompletedCount={completedCount}
      initialAllCount={allCount}
      availablePlantCodes={plantCodes}
      canEnterOdometer={canEnterOdometer}
      canReopenTrip={canReopenTrip}
      tripLockConfig={tripLockConfig}
    />
  );
}
