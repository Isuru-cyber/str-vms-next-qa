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

  const where: any = {};
  if (!isAdmin(user) && user.plantIds && user.plantIds.length > 0) {
    where.tripRequests = {
      some: {
        request: {
          plantId: { in: user.plantIds },
        },
      },
    };
  } else if (!isAdmin(user) && (!user.plantIds || user.plantIds.length === 0)) {
    where.id = -1;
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
  const canManageGatePass = can(user, "issue_gate_pass") || can(user, "dispatch_trips") || can(user, "dispatch_audit") || isAdmin(user);
  const canReopenTrip = can(user, "reopen_trips") || isAdmin(user);
  const tripLockConfig = await getTripLockConfig();

  return (
    <TripsRegistry
      initialTrips={trips}
      canEnterOdometer={canEnterOdometer}
      canManageGatePass={canManageGatePass}
      canReopenTrip={canReopenTrip}
      tripLockConfig={tripLockConfig}
    />
  );
}
