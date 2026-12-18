import React from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AppShell } from "@/components/layout/AppShell";
import { prisma } from "@/lib/prisma";
import { ensureCurrentMonthFuelRate } from "@/lib/fuel-rate";
import { getTripLockConfig } from "@/lib/trip-locks";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSession();

  if (!user) {
    redirect("/login");
  }

  const [unreadCount, fuelRateInfo, tripLockConfig] = await Promise.all([
    prisma.notification
      .count({
        where: {
          isRead: 0,
          OR: [{ userId: user.id }, { roleTarget: user.roleCode }],
        },
      })
      .catch(() => 0),
    ensureCurrentMonthFuelRate(),
    getTripLockConfig(),
  ]);

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadCount}
      fuelRateInfo={fuelRateInfo}
      tripLockConfig={tripLockConfig}
    >
      {children}
    </AppShell>
  );
}
