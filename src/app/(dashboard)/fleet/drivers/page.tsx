import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/permission-utils";
import { DriverRegistry } from "@/components/fleet/DriverRegistry";

export default async function DriversPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!can(user, "view_fleet")) redirect("/");
  let drivers: any[] = [];
  let vehicles: any[] = [];
  let plants: any[] = [];

  try {
    const [dList, vList, pList] = await Promise.all([
      prisma.driver.findMany({
        where: { active: 1 },
        orderBy: { id: "asc" },
        include: {
          linkedVehicle: true,
          linkedPlant: true,
        },
      }),
      prisma.vehicle.findMany({
        where: { active: 1 },
        orderBy: { vehicleNumber: "asc" },
      }),
      prisma.plant.findMany({
        where: { active: 1 },
        orderBy: { sortOrder: "asc" },
      }),
    ]);

    drivers = dList;
    vehicles = vList;
    plants = pList;
  } catch (e) {
    drivers = [];
    vehicles = [];
    plants = [];
  }

  return (
    <DriverRegistry
      initialDrivers={JSON.parse(JSON.stringify(drivers))}
      vehicles={JSON.parse(JSON.stringify(vehicles))}
      plants={JSON.parse(JSON.stringify(plants))}
    />
  );
}
