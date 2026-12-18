import { prisma } from "@/lib/prisma";
import { getFuelRateMap } from "@/lib/fuel-rate";
import { isAdmin } from "@/lib/permission-utils";

export async function getReportsInitialData(user?: { roleCode?: string; plantIds?: number[] } | null) {
  const tripWhere: any = {};
  const reqWhere: any = {};
  const plantWhere: any = {};

  if (user && !isAdmin(user as any)) {
    if (!user.plantIds || user.plantIds.length === 0) {
      tripWhere.id = -1;
      reqWhere.id = -1;
      plantWhere.id = -1;
    } else {
      tripWhere.tripRequests = { some: { request: { plantId: { in: user.plantIds } } } };
      reqWhere.plantId = { in: user.plantIds };
      plantWhere.id = { in: user.plantIds };
    }
  }

  const [trips, requests, vehicles, plants, routes, fuelInfo] = await Promise.all([
    prisma.deliveryTrip
      .findMany({
        where: tripWhere,
        take: 2500,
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
      .catch(() => []),
    prisma.vehicleRequest
      .findMany({
        where: reqWhere,
        take: 3000,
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
      .catch(() => []),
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
    trips: JSON.parse(JSON.stringify(trips)),
    requests: JSON.parse(JSON.stringify(requests)),
    vehicles: JSON.parse(JSON.stringify(vehicles)),
    plants: JSON.parse(JSON.stringify(plants)),
    routes: JSON.parse(JSON.stringify(routes)),
    dieselRate: fuelInfo.currentRate,
    fuelRatesMap: fuelInfo.map,
    currentMonth: fuelInfo.currentMonth,
  };
}
