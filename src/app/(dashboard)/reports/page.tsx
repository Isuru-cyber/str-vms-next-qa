import React from "react";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { hasFgAccess, hasShuttleAccess } from "@/lib/permission-utils";
import { can, isAdmin } from "@/lib/permissions";
import { ReportsHubClient } from "@/components/reports/ReportsHubClient";
import { getFuelRateMap } from "@/lib/fuel-rate";

export const metadata = {
  title: "Data Reports | STR-VMS",
  description: "Comprehensive operational data reports, vehicle statements, plant cost share, and Excel exports.",
};

export default async function ReportsPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!hasFgAccess(user)) redirect(hasShuttleAccess(user) ? "/shuttle/gate" : "/login");
  if (!isAdmin(user) && !can(user, "view_cost_reports")) redirect("/");

  const plantIds = user.plantIds || [];
  const tripWhere = !isAdmin(user)
    ? plantIds.length > 0
      ? { tripRequests: { some: { request: { plantId: { in: plantIds } } } } }
      : { id: -1 }
    : {};
  const reqWhere = !isAdmin(user)
    ? plantIds.length > 0
      ? { plantId: { in: plantIds } }
      : { id: -1 }
    : {};

  const [trips, requests, vehicles, plants, routes, fuelRateInfo] = await Promise.all([
    prisma.deliveryTrip
      .findMany({
        where: tripWhere,
        take: 1500,
        orderBy: { createdAt: "desc" },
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
          },
        },
      })
      .catch(() => [] as any[]),
    prisma.vehicleRequest
      .findMany({
        where: reqWhere,
        take: 2000,
        orderBy: { createdAt: "desc" },
        include: {
          plant: true,
          fromLocation: true,
          toLocation: true,
          tripRequests: {
            include: {
              trip: true,
            },
          },
        },
      })
      .catch(() => [] as any[]),
    prisma.vehicle
      .findMany({
        where: { active: 1 },
        orderBy: { vehicleNumber: "asc" },
        include: {
          drivers: true,
        },
      })
      .catch(() => [] as any[]),
    prisma.plant
      .findMany({
        orderBy: { sortOrder: "asc" },
      })
      .catch(() => [] as any[]),
    prisma.route
      .findMany({
        where: { active: 1 },
        select: {
          id: true,
          originLocationId: true,
          totalDistanceKm: true,
          stops: {
            select: { locationId: true, stopSequence: true, cumulativeDistanceKm: true },
          },
        },
      })
      .catch(() => [] as any[]),
    getFuelRateMap().catch(() => ({ map: {} as Record<string, number>, currentMonth: "", currentRate: 382 })),
  ]);

  const { map: fuelRatesMap, currentMonth: currentMonthStr, currentRate: dieselRate } = fuelRateInfo;

  return (
    <div className="w-full px-2 sm:px-3.5 py-2 space-y-2">
      <ReportsHubClient
        initialTrips={JSON.parse(JSON.stringify(trips))}
        initialRequests={JSON.parse(JSON.stringify(requests))}
        initialVehicles={JSON.parse(JSON.stringify(vehicles))}
        initialPlants={JSON.parse(JSON.stringify(plants))}
        initialRoutes={JSON.parse(JSON.stringify(routes))}
        dieselRate={dieselRate}
        fuelRatesMap={fuelRatesMap}
        currentMonth={currentMonthStr}
      />
    </div>
  );
}
