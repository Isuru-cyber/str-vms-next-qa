import React from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAdmin } from "@/lib/permissions";
import { hasFgAccess, hasShuttleAccess, can } from "@/lib/permission-utils";
import { ensureCurrentMonthFuelRate, getFuelRateMap } from "@/lib/fuel-rate";
import { getCurrentColomboMonthRange, getDashboardRangeData } from "@/lib/reports-data";
import { ExecutiveDashboardClient } from "@/components/dashboard/ExecutiveDashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }
  if (!hasFgAccess(user)) {
    if (hasShuttleAccess(user)) {
      redirect(can(user, "view_shuttle") || isAdmin(user) ? "/shuttle" : "/shuttle/gate");
    }
    redirect("/login");
  }

  const tripWhere: any = { status: { not: "CANCELLED" } };
  const requestWhere: any = {};
  const vehicleWhere: any = { active: 1 };
  const plantWhere: any = { active: 1 };

  if (!isAdmin(user)) {
    if (user.plantIds && user.plantIds.length > 0) {
      tripWhere.tripRequests = {
        some: {
          request: {
            plantId: { in: user.plantIds },
          },
        },
      };
      requestWhere.plantId = { in: user.plantIds };
      plantWhere.id = { in: user.plantIds };
      vehicleWhere.OR = [
        { defaultLocation: { plantId: { in: user.plantIds } } },
        { drivers: { some: { linkedPlantId: { in: user.plantIds } } } },
      ];
    } else {
      tripWhere.id = -1;
      requestWhere.id = -1;
      vehicleWhere.id = -1;
      plantWhere.id = -1;
    }
  }

  const now = new Date();
  const currentMonthLabel = now.toLocaleDateString("en-US", { month: "short", year: "numeric" });

  let dieselRate = 382.0;
  let fuelRatesMap: Record<string, number> = {};
  let trips: any[] = [];
  let requests: any[] = [];
  let vehicles: any[] = [];
  let plants: any[] = [];
  let routes: any[] = [];

  try {
    const { startDate, endDate } = getCurrentColomboMonthRange();
    const [currentFuel, rateMap, dbVehicles, dbPlants, dbRoutes, rangeData] = await Promise.all([
      ensureCurrentMonthFuelRate().catch(() => null),
      getFuelRateMap().catch(() => ({})),
      prisma.vehicle.findMany({
        where: vehicleWhere,
        select: {
          id: true,
          vehicleNumber: true,
          vehicleCategory: true,
          vehicleType: true,
          ownershipType: true,
          paymentBasis: true,
          status: true,
          monthlyFixedRate: true,
          monthlyKmLimit: true,
          extraKmRate: true,
          fuelConsumptionKml: true,
          runningCostPerKm: true,
          profitPerKm: true,
          fixedCostPerDay: true,
        },
        orderBy: { vehicleNumber: "asc" },
      }),
      prisma.plant.findMany({
        where: plantWhere,
        select: { id: true, code: true, name: true },
        orderBy: { code: "asc" },
      }),
      prisma.route.findMany({
        where: { active: 1 },
        select: {
          id: true,
          originLocationId: true,
          totalDistanceKm: true,
          stops: {
            select: { locationId: true, stopSequence: true, cumulativeDistanceKm: true },
          },
        },
      }),
      getDashboardRangeData(user, startDate, endDate),
    ]);

    if (currentFuel?.dieselRate) {
      dieselRate = Number(currentFuel.dieselRate);
    }
    fuelRatesMap = (rateMap as any)?.map || {};
    vehicles = JSON.parse(JSON.stringify(dbVehicles));
    plants = JSON.parse(JSON.stringify(dbPlants));
    routes = JSON.parse(JSON.stringify(dbRoutes));
    trips = rangeData.trips;
    requests = rangeData.requests;
  } catch (error) {
    console.error("Dashboard SSR Data Fetch Error:", error);
  }

  return (
    <ExecutiveDashboardClient
      initialTrips={trips}
      initialRequests={requests}
      initialVehicles={vehicles}
      initialPlants={plants}
      initialRoutes={routes}
      dieselRate={dieselRate}
      fuelRatesMap={fuelRatesMap}
      currentMonthLabel={currentMonthLabel}
    />
  );
}
