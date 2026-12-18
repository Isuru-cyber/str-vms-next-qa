import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { isAdmin, hasShuttleAccess } from "@/lib/permission-utils";
import { ShuttleSettingsClient } from "@/components/shuttle/ShuttleSettingsClient";

export const dynamic = "force-dynamic";

export default async function ShuttleSettingsPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!hasShuttleAccess(user) || !isAdmin(user)) redirect("/shuttle");

  const [locations, settingsRows, users, slas] = await Promise.all([
    prisma.shuttleLocation.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    }),
    prisma.shuttleSetting.findMany(),
    prisma.user.findMany({
      where: {
        OR: [
          { role: { code: "SECURITY_GATE" } },
          { permissions: { some: { permissionKey: { in: ["view_shuttle", "shuttle_gate_capture"] } } } },
        ],
      },
      orderBy: { id: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        active: true,
        shuttleLocationId: true,
        shuttleLocation: { select: { id: true, code: true, name: true } },
        role: { select: { id: true, code: true, name: true } },
      },
    }),
    prisma.shuttleTransitSla.findMany({
      include: {
        fromLocation: { select: { id: true, code: true, name: true } },
        toLocation: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ fromLocationId: "asc" }, { toLocationId: "asc" }],
    }),
  ]);

  const settings: Record<string, string> = {};
  for (const s of settingsRows) settings[s.settingKey] = s.settingValue;

  return (
    <ShuttleSettingsClient
      initialLocations={JSON.parse(JSON.stringify(locations))}
      initialSettings={settings}
      initialUsers={JSON.parse(JSON.stringify(users))}
      initialSlas={JSON.parse(JSON.stringify(slas))}
    />
  );
}
