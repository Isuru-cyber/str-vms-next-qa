import React from "react";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAdmin, can, hasFgAccess, hasShuttleAccess } from "@/lib/permission-utils";
import { redirect } from "next/navigation";
import { RequestsRegistryClient } from "@/components/requests/RequestsRegistryClient";

export const dynamic = "force-dynamic";

function getThisWeekColomboRange() {
  const slNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Colombo" }));
  const y = slNow.getFullYear();
  const m = slNow.getMonth() + 1;
  const d = slNow.getDate();
  const dow = slNow.getDay() || 7;
  const pad = (n: number) => String(n).padStart(2, "0");
  const fmt = (dt: Date) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  const mon = new Date(y, m - 1, d - dow + 1);
  const sun = new Date(y, m - 1, d - dow + 7);
  return {
    gte: new Date(`${fmt(mon)}T00:00:00.000+05:30`),
    lte: new Date(`${fmt(sun)}T23:59:59.999+05:30`),
  };
}

export default async function RequestsPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!hasFgAccess(user)) redirect(hasShuttleAccess(user) ? "/shuttle/gate" : "/login");

  const isManagement = isAdmin(user) || can(user, "allocate_trips");

  const baseWhere: any = {};
  if (!isManagement) {
    baseWhere.requesterId = user ? user.id : -1;
  } else if (!isAdmin(user)) {
    if (!user.plantIds || user.plantIds.length === 0) {
      baseWhere.id = -1;
    } else {
      baseWhere.plantId = { in: user.plantIds };
    }
  }

  const weekRange = getThisWeekColomboRange();
  const initialWhere = {
    ...baseWhere,
    OR: [
      { requiredDate: weekRange },
      { AND: [{ requiredDate: null }, { createdAt: weekRange }] },
    ],
  };

  const [requests, totalCount, allCount, plants, operations] = await Promise.all([
    prisma.vehicleRequest.findMany({
      where: initialWhere,
      take: 50,
      orderBy: [{ requiredDate: "desc" }, { id: "desc" }],
      include: {
        plant: true,
        operation: true,
        subOperation: true,
        fromLocation: true,
        toLocation: true,
        requester: {
          select: {
            id: true,
            name: true,
            email: true,
            userCode: true,
          },
        },
        tripRequests: {
          include: {
            trip: {
              include: {
                vehicle: true,
                driver: true,
                route: true,
              },
            },
          },
        },
      },
    }),
    prisma.vehicleRequest.count({ where: initialWhere }),
    prisma.vehicleRequest.count({ where: baseWhere }),
    prisma.plant.findMany({
      where: !isAdmin(user) && user.plantIds?.length ? { id: { in: user.plantIds } } : {},
      orderBy: { sortOrder: "asc" },
    }),
    prisma.operation.findMany({ orderBy: { name: "asc" } }),
  ]);

  const serializedRequests = JSON.parse(JSON.stringify(requests));

  return (
    <div className="w-full">
      <RequestsRegistryClient
        initialRequests={serializedRequests}
        initialTotalCount={totalCount}
        initialAllCount={allCount}
        plants={plants}
        operations={operations}
        currentUser={user}
      />
    </div>
  );
}
