import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { can, isAdmin } from "@/lib/permission-utils";
import { SettingsHub } from "@/components/settings/SettingsHub";

export default async function SettingsPage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }

  if (!isAdmin(user) && !can(user, "manage_users") && !can(user, "manage_mail_templates")) {
    redirect("/");
  }

  let users: any[] = [];
  try {
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
    const [dbUsers, failedLogins] = await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
          userCode: true,
          name: true,
          email: true,
          roleId: true,
          themePreference: true,
          sidebarHiddenItems: true,
          active: true,
          mustChangePassword: true,
          shuttleLocationId: true,
          shuttleLocation: { select: { id: true, name: true, code: true } },
          createdAt: true,
          role: true,
          plants: { include: { plant: true } },
          permissions: true,
        },
        orderBy: { id: "asc" },
      }),
      prisma.activityLog
        .groupBy({
          by: ["recordId"],
          where: {
            module: "AUTH",
            action: "FAILED_LOGIN",
            createdAt: { gte: fifteenMinutesAgo },
          },
          _count: { _all: true },
        })
        .catch(() => []),
    ]);

    const failedMap: Record<string, number> = {};
    for (const row of failedLogins as any[]) {
      if (row.recordId) {
        failedMap[String(row.recordId).toLowerCase()] = row._count?._all || 0;
      }
    }

    users = dbUsers.map((u) => {
      const failedCount = failedMap[String(u.email || "").toLowerCase()] || 0;
      return {
        ...u,
        failedLoginCount: failedCount,
        isLockedOut: failedCount >= 5,
      };
    });
  } catch (e) {
    users = [];
  }

  let activityLogs: any[] = [];
  try {
    activityLogs = await prisma.activityLog.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true, roleId: true } },
      },
    });
  } catch (e) {
    activityLogs = [];
  }

  let mailTemplates: any[] = [];
  try {
    mailTemplates = await prisma.mailTemplate.findMany({
      orderBy: { id: "asc" },
    });
  } catch (e) {
    mailTemplates = [];
  }

  let systemSettings: any[] = [];
  try {
    systemSettings = await prisma.systemSetting.findMany({
      orderBy: { id: "asc" },
    });
  } catch (e) {
    systemSettings = [];
  }

  let roles: any[] = [];
  try {
    roles = await prisma.role.findMany({
      orderBy: { id: "asc" },
    });
  } catch (e) {
    roles = [];
  }

  let plants: any[] = [];
  try {
    plants = await prisma.plant.findMany({
      orderBy: { sortOrder: "asc" },
    });
  } catch (e) {
    plants = [];
  }

  let shuttleLocations: any[] = [];
  let shuttleSettings: Record<string, string> = {};
  let shuttleSlas: any[] = [];
  let tableCounts = {
    requests: 0,
    trips: 0,
    vehicles: 0,
    drivers: 0,
    users: users.length,
    shuttleLogs: 0,
  };
  try {
    const [sLocs, sSettingsRows, sSlas, reqCount, tripCount, vehCount, drvCount, shuttleLogCount] = await Promise.all([
      prisma.shuttleLocation.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
      prisma.shuttleSetting.findMany().catch(() => []),
      prisma.shuttleTransitSla
        .findMany({
          include: {
            fromLocation: { select: { id: true, code: true, name: true } },
            toLocation: { select: { id: true, code: true, name: true } },
          },
          orderBy: [{ fromLocationId: "asc" }, { toLocationId: "asc" }],
        })
        .catch(() => []),
      prisma.vehicleRequest.count(),
      prisma.deliveryTrip.count(),
      prisma.vehicle.count(),
      prisma.driver.count(),
      prisma.shuttleVisitLog.count().catch(() => 0),
    ]);
    shuttleLocations = sLocs;
    for (const s of sSettingsRows as any[]) {
      shuttleSettings[s.settingKey] = s.settingValue;
    }
    shuttleSlas = sSlas;
    tableCounts = {
      requests: reqCount,
      trips: tripCount,
      vehicles: vehCount,
      drivers: drvCount,
      users: users.length,
      shuttleLogs: shuttleLogCount,
    };
  } catch (e) {
    // keep defaults
  }

  return (
    <SettingsHub
      initialUsers={JSON.parse(JSON.stringify(users))}
      initialLogs={JSON.parse(JSON.stringify(activityLogs))}
      initialTemplates={JSON.parse(JSON.stringify(mailTemplates))}
      initialSettings={JSON.parse(JSON.stringify(systemSettings))}
      roles={JSON.parse(JSON.stringify(roles))}
      plants={JSON.parse(JSON.stringify(plants))}
      shuttleLocations={JSON.parse(JSON.stringify(shuttleLocations))}
      shuttleSettings={shuttleSettings}
      shuttleSlas={JSON.parse(JSON.stringify(shuttleSlas))}
      tableCounts={tableCounts}
      currentUser={{
        id: user.id,
        roleCode: user.roleCode,
        permissions: user.permissions,
      }}
    />
  );
}
