import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/permission-utils";
import { LocationRegistry } from "@/components/locations/LocationRegistry";

export default async function LocationMasterPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!can(user, "view_locations")) redirect("/");
  let locations: any[] = [];
  let plants: any[] = [];
  try {
    [locations, plants] = await Promise.all([
      prisma.location.findMany({
        orderBy: { locationName: "asc" },
        include: { plant: true },
      }),
      prisma.plant.findMany({
        orderBy: { sortOrder: "asc" },
      }),
    ]);
  } catch (e) {
    locations = [];
    plants = [];
  }

  return (
    <LocationRegistry
      initialLocations={JSON.parse(JSON.stringify(locations))}
      plants={JSON.parse(JSON.stringify(plants))}
    />
  );
}
