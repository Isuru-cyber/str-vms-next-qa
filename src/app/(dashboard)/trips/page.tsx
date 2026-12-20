import React from "react";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { isAdmin, can } from "@/lib/permissions";
import { hasFgAccess, hasShuttleAccess } from "@/lib/permission-utils";
import { redirect } from "next/navigation";
import { TripsRegistry } from "@/components/trips/TripsRegistry";
import { getTripLockConfig } from "@/lib/trip-locks";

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
  try {
    const dbTrips = await prisma.deliveryTrip.findMany({
      where,
      take: 200,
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
    });

    trips = JSON.parse(JSON.stringify(dbTrips));
  } catch (error) {
    console.error("Error loading delivery trips:", error);
  }

  const canEnterOdometer = can(user, "enter_odometer") || isAdmin(user);
  const canReopenTrip = can(user, "reopen_trips") || isAdmin(user);
  const tripLockConfig = await getTripLockConfig();

  return (
    <TripsRegistry
      initialTrips={trips}
      canEnterOdometer={canEnterOdometer}
      canReopenTrip={canReopenTrip}
      tripLockConfig={tripLockConfig}
    />
  );
}
