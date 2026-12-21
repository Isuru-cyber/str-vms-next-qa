import { prisma } from "@/lib/prisma";
import { getFuelRateMap } from "@/lib/fuel-rate";
import { isAdmin } from "@/lib/permission-utils";

export function getCurrentColomboMonthRange() {
  const slNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Colombo" }));
  const y = slNow.getFullYear();
  const m = slNow.getMonth() + 1;
  const lastDay = new Date(y, m, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  const currentMonth = `${y}-${pad(m)}`;
  const startDate = `${currentMonth}-01`;
  const endDate = `${currentMonth}-${pad(lastDay)}`;
  return { currentMonth, startDate, endDate };
}

export function buildColomboDateRangeWhere(startDate?: string, endDate?: string) {
  if (!startDate && !endDate) return undefined;
  const range: any = {};
  if (startDate) range.gte = new Date(`${startDate}T00:00:00.000+05:30`);
  if (endDate) range.lte = new Date(`${endDate}T23:59:59.999+05:30`);
  return range;
}

export async function getReportsRangeData(
  user?: { roleCode?: string; plantIds?: number[] } | null,
  startDate?: string,
  endDate?: string
) {
  const tripWhere: any = {};
  const reqWhere: any = {};

  if (user && !isAdmin(user as any)) {
    if (!user.plantIds || user.plantIds.length === 0) {
      tripWhere.id = -1;
      reqWhere.id = -1;
    } else {
      tripWhere.tripRequests = { some: { request: { plantId: { in: user.plantIds } } } };
      reqWhere.plantId = { in: user.plantIds };
    }
  }

  const createdRange = buildColomboDateRangeWhere(startDate, endDate);
  if (createdRange) {
    tripWhere.createdAt = createdRange;
    reqWhere.createdAt = createdRange;
  }

  // No `take` limit: returns 100% of records in the requested date range
  const [trips, requests] = await Promise.all([
    prisma.deliveryTrip
      .findMany({
        where: tripWhere,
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
      .catch((err) => {
        console.error("[getReportsRangeData] trips query failed:", err);
        return [];
      }),
    prisma.vehicleRequest
      .findMany({
        where: reqWhere,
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
      .catch((err) => {
        console.error("[getReportsRangeData] requests query failed:", err);
        return [];
      }),
  ]);

  return {
    trips: JSON.parse(JSON.stringify(trips)),
    requests: JSON.parse(JSON.stringify(requests)),
  };
}

export async function getDashboardRangeData(
  user?: { roleCode?: string; plantIds?: number[] } | null,
  startDate?: string,
  endDate?: string
) {
  const tripWhere: any = {};
  const reqBaseWhere: any = {};

  if (user && !isAdmin(user as any)) {
    if (!user.plantIds || user.plantIds.length === 0) {
      tripWhere.id = -1;
      reqBaseWhere.id = -1;
    } else {
      tripWhere.tripRequests = { some: { request: { plantId: { in: user.plantIds } } } };
      reqBaseWhere.plantId = { in: user.plantIds };
    }
  }

  const createdRange = buildColomboDateRangeWhere(startDate, endDate);
  if (createdRange) {
    tripWhere.createdAt = createdRange;
  }

  // For requests, include both requests in the date range AND any currently pending/submitted requests
  // so the "Pending Requests" KPI card is always accurate regardless of date range.
  const reqWhere: any = createdRange
    ? {
        ...reqBaseWhere,
        OR: [{ createdAt: createdRange }, { status: { in: ["SUBMITTED", "PENDING"] } }],
      }
    : reqBaseWhere;

  const [trips, requests] = await Promise.all([
    prisma.deliveryTrip
      .findMany({
        where: tripWhere,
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
              monthlyKmLimit: true,
              extraKmRate: true,
              fuelConsumptionKml: true,
              runningCostPerKm: true,
              profitPerKm: true,
              fixedCostPerDay: true,
            },
          },
          driver: { select: { id: true, name: true } },
          route: { select: { id: true, routeName: true, totalDistanceKm: true } },
          tripRequests: {
            select: {
              requestId: true,
              loadingSequence: true,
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
                  plannedDistanceKm: true,
                  plant: { select: { id: true, code: true, name: true } },
                  fromLocation: { select: { id: true, locationName: true } },
                  toLocation: { select: { id: true, locationName: true } },
                },
              },
            },
          },
        },
      })
      .catch((err) => {
        console.error("[getDashboardRangeData] trips query failed:", err);
        return [];
      }),
    prisma.vehicleRequest
      .findMany({
        where: reqWhere,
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
          fromLocation: { select: { id: true, locationName: true } },
          toLocation: { select: { id: true, locationName: true } },
        },
      })
      .catch((err) => {
        console.error("[getDashboardRangeData] requests query failed:", err);
        return [];
      }),
  ]);

  return {
    trips: JSON.parse(JSON.stringify(trips)),
    requests: JSON.parse(JSON.stringify(requests)),
  };
}

export async function getReportsInitialData(
  user?: { roleCode?: string; plantIds?: number[] } | null
) {
  const { currentMonth, startDate, endDate } = getCurrentColomboMonthRange();
  const plantWhere: any = {};

  if (user && !isAdmin(user as any)) {
    if (!user.plantIds || user.plantIds.length === 0) {
      plantWhere.id = -1;
    } else {
      plantWhere.id = { in: user.plantIds };
    }
  }

  const [rangeData, vehicles, plants, routes, fuelInfo] = await Promise.all([
    getReportsRangeData(user, startDate, endDate),
    prisma.vehicle
      .findMany({
        where: { active: 1 },
        orderBy: { vehicleNumber: "asc" },
        include: { drivers: true },
      })
      .catch(() => []),
    prisma.plant
      .findMany({
        where: plantWhere,
        orderBy: { sortOrder: "asc" },
      })
      .catch(() => []),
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
      .catch(() => []),
    getFuelRateMap(),
  ]);

  return {
    trips: rangeData.trips,
    requests: rangeData.requests,
    vehicles: JSON.parse(JSON.stringify(vehicles)),
    plants: JSON.parse(JSON.stringify(plants)),
    routes: JSON.parse(JSON.stringify(routes)),
    dieselRate: fuelInfo.currentRate,
    fuelRatesMap: fuelInfo.map,
    currentMonth: fuelInfo.currentMonth || currentMonth,
  };
}
