import React from "react";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { isAdmin, can } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { FullTripDetailsClient } from "@/components/trips/FullTripDetailsClient";
import { ensureCurrentMonthFuelRate, getFuelRateMap } from "@/lib/fuel-rate";

export const dynamic = "force-dynamic";

export default async function FullTripDetailsPage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  // Authorization check: User must have view_trips permission
  if (!can(user, "view_trips")) {
    redirect("/");
  }

  // Plant access filter:
  // If non-admin user has specific assigned plants, filter by those plants.
  // If user has company-wide access (no plantIds or isAdmin), show all trips.
  const where: any = {};
  if (!isAdmin(user)) {
    if (!user.plantIds || user.plantIds.length === 0) {
      where.id = -1;
    } else {
      where.tripRequests = {
        some: {
          request: {
            plantId: { in: user.plantIds },
          },
        },
      };
    }
  }

  let trips: any[] = [];
  let totalCount = 0;
  let allCount = 0;
  let plants: any[] = [];
  let vehicles: any[] = [];
  let masterOptions: any[] = [];

  let fuelRatesMap: Record<string, number> = {};
  let dieselRate = 382.0;

  // Compute current month date range in Asia/Colombo for fast initial SSR load (Page 1, 50 rows)
  const slNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Colombo" }));
  const slYear = slNow.getFullYear();
  const slMonth = slNow.getMonth() + 1;
  const lastDay = new Date(slYear, slMonth, 0).getDate();
  const monthStartStr = `${slYear}-${String(slMonth).padStart(2, "0")}-01`;
  const monthEndStr = `${slYear}-${String(slMonth).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  const initialMonthWhere = {
    ...where,
    createdAt: {
      gte: new Date(`${monthStartStr}T00:00:00.000+05:30`),
      lte: new Date(`${monthEndStr}T23:59:59.999+05:30`),
    },
  };

  try {
    const [dbTrips, dbMonthCount, dbAllCount, dbPlants, dbVehicles, dbMaster, dbFuelRatesMap, currentFuel] = await Promise.all([
      prisma.deliveryTrip.findMany({
        where: initialMonthWhere,
        take: 50,
        orderBy: { id: "desc" },
        include: {
          vehicle: {
            include: {
              defaultLocation: true,
            },
          },
          driver: true,
          route: {
            include: {
              originLocation: true,
            },
          },
          gatePasses: {
            orderBy: { id: "asc" },
          },
          reconciliations: {
            orderBy: { id: "desc" },
            take: 1,
          },
          tripRequests: {
            include: {
              request: {
                include: {
                  plant: true,
                  fromLocation: true,
                  toLocation: true,
                  subOperation: true,
                  requester: {
                    select: { id: true, name: true, email: true, userCode: true },
                  },
                },
              },
            },
            orderBy: { loadingSequence: "asc" },
          },
          completedByUser: {
            select: { id: true, name: true, email: true },
          },
        },
      }),

      prisma.deliveryTrip.count({ where: initialMonthWhere }),
      prisma.deliveryTrip.count({ where }),

      prisma.plant.findMany({
        where: !isAdmin(user) && user.plantIds?.length ? { id: { in: user.plantIds } } : {},
        orderBy: { sortOrder: "asc" },
      }),

      prisma.vehicle.findMany({
        where: { active: 1 },
        orderBy: { vehicleNumber: "asc" },
        select: {
          id: true,
          vehicleNumber: true,
          vehicleType: true,
          vehicleCategory: true,
          ownershipType: true,
        },
      }),

      prisma.masterData.findMany({
        where: {
          active: 1,
          category: {
            code: { in: ["DELIVERY_WINDOW", "PLANNING_TYPE", "REQUESTED_BY"] },
          },
        },
        include: { category: true },
        orderBy: { sortOrder: "asc" },
      }),

      getFuelRateMap(),
      ensureCurrentMonthFuelRate(),
    ]);

    trips = JSON.parse(JSON.stringify(dbTrips));
    totalCount = dbMonthCount;
    allCount = dbAllCount;
    plants = JSON.parse(JSON.stringify(dbPlants));
    vehicles = JSON.parse(JSON.stringify(dbVehicles));
    masterOptions = JSON.parse(JSON.stringify(dbMaster));
    fuelRatesMap = (dbFuelRatesMap as any)?.map || {};
    dieselRate = currentFuel.dieselRate;
  } catch (error) {
    console.error("Error loading full trip details in SSR:", error);
  }

  const deliveryWindows = masterOptions
    .filter((m) => m.category.code === "DELIVERY_WINDOW")
    .map((m) => ({ code: m.code, name: m.name }));
  const planningTypes = masterOptions
    .filter((m) => m.category.code === "PLANNING_TYPE")
    .map((m) => ({ code: m.code, name: m.name }));
  const requestedByDepts = masterOptions
    .filter((m) => m.category.code === "REQUESTED_BY")
    .map((m) => ({ code: m.code, name: m.name }));

  return (
    <FullTripDetailsClient
      initialTrips={trips}
      initialTotalCount={totalCount}
      initialAllCount={allCount}
      plants={plants}
      vehicles={vehicles}
      masterOptions={{
        deliveryWindows,
        planningTypes,
        requestedByDepts,
      }}
      fuelRatesMap={fuelRatesMap}
      dieselRate={dieselRate}
    />
  );
}
