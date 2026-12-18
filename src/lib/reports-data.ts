import { prisma } from "@/lib/prisma";
import { getFuelRateMap } from "@/lib/fuel-rate";

export async function getReportsInitialData() {
  let trips: any[] = [];
  try {
    trips = await prisma.deliveryTrip.findMany({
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
    });
  } catch (err) {
    trips = [];
  }

  let requests: any[] = [];
  try {
    requests = await prisma.vehicleRequest.findMany({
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
    });
  } catch (err) {
    requests = [];
  }

  let vehicles: any[] = [];
  try {
    vehicles = await prisma.vehicle.findMany({
      where: { active: 1 },
      orderBy: { vehicleNumber: "asc" },
      include: {
        drivers: true,
      },
    });
  } catch (err) {
    vehicles = [];
  }

  let plants: any[] = [];
  try {
    plants = await prisma.plant.findMany({
      orderBy: { sortOrder: "asc" },
    });
  } catch (err) {
    plants = [];
  }

  let routes: any[] = [];
  try {
    routes = await prisma.route.findMany({
      where: { active: 1 },
      select: {
        id: true,
        originLocationId: true,
        totalDistanceKm: true,
        stops: {
          select: { locationId: true, stopSequence: true, cumulativeDistanceKm: true },
        },
      },
    });
  } catch (err) {
    routes = [];
  }

  const { map: fuelRatesMap, currentMonth: currentMonthStr, currentRate: dieselRate } = await getFuelRateMap();

  return {
    trips: JSON.parse(JSON.stringify(trips)),
    requests: JSON.parse(JSON.stringify(requests)),
    vehicles: JSON.parse(JSON.stringify(vehicles)),
    plants: JSON.parse(JSON.stringify(plants)),
    routes: JSON.parse(JSON.stringify(routes)),
    dieselRate,
    fuelRatesMap,
    currentMonth: currentMonthStr,
  };
}
