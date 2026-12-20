import React from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAdmin } from "@/lib/permissions";
import { hasFgAccess, hasShuttleAccess, can } from "@/lib/permission-utils";
import { ensureCurrentMonthFuelRate, getFuelRateMap } from "@/lib/fuel-rate";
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
    const [currentFuel, rateMap, dbVehicles, dbPlants, dbRoutes, dbTrips, dbRequests] = await Promise.all([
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
      prisma.deliveryTrip.findMany({
        where: tripWhere,
        take: 1500,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          tripNo: true,
          status: true,
          createdAt: true,
          completedAt: true,
          plannedKm: true,
          actualKm: true,
          paymentBasis: true,
          allocationMode: true,
          routeId: true,
          totalTripCost: true,
          actualCost: true,
          estimatedCost: true,
          dieselRateApplied: true,
          vehicleId: true,
          vehicle: {
            select: {
              id: true,
              vehicleNumber: true,
              vehicleCategory: true,
              vehicleType: true,
              ownershipType: true,
              paymentBasis: true,
              monthlyFixedRate: true,
              fuelConsumptionKml: true,
              runningCostPerKm: true,
              profitPerKm: true,
              fixedCostPerDay: true,
            },
          },
          driver: { select: { id: true, name: true } },
          route: { select: { id: true, routeName: true } },
          tripRequests: {
            select: {
              requestId: true,
              request: {
                select: {
                  id: true,
                  requestCode: true,
                  plantId: true,
                  fromLocationId: true,
                  toLocationId: true,
                  requiredKg: true,
                  requiredCbm: true,
                  boxCount: true,
                  status: true,
                  requiredDate: true,
                  plant: { select: { id: true, code: true, name: true } },
                },
              },
            },
          },
        },
      }),
      prisma.vehicleRequest.findMany({
        where: requestWhere,
        take: 2000,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          requestCode: true,
          plantId: true,
          status: true,
          urgency: true,
          requiredDate: true,
          createdAt: true,
          requiredKg: true,
          requiredCbm: true,
          boxCount: true,
          plant: { select: { id: true, code: true, name: true } },
          fromLocation: { select: { locationName: true } },
          toLocation: { select: { locationName: true } },
        },
      }),
    ]);

    if (currentFuel?.dieselRate) {
      dieselRate = Number(currentFuel.dieselRate);
    }
    fuelRatesMap = (rateMap as any)?.map || {};
    vehicles = JSON.parse(JSON.stringify(dbVehicles));
    plants = JSON.parse(JSON.stringify(dbPlants));
    routes = JSON.parse(JSON.stringify(dbRoutes));
    trips = JSON.parse(JSON.stringify(dbTrips));
    requests = JSON.parse(JSON.stringify(dbRequests));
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
