import React from "react";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { can, isAdmin } from "@/lib/permissions";
import { hasFgAccess, hasShuttleAccess } from "@/lib/permission-utils";
import { getReportsInitialData } from "@/lib/reports-data";
import { ReportsHubClient } from "@/components/reports/ReportsHubClient";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!hasFgAccess(user)) redirect(hasShuttleAccess(user) ? "/shuttle/gate" : "/login");
  if (!isAdmin(user) && !can(user, "view_cost_reports") && !can(user, "view_reports")) {
    redirect("/");
  }

  const data = await getReportsInitialData(user);

  return (
    <div className="w-full px-2 sm:px-3.5 py-2 space-y-2">
      <ReportsHubClient
        initialTrips={data.trips}
        initialRequests={data.requests}
        initialVehicles={data.vehicles}
        initialPlants={data.plants}
        initialRoutes={data.routes}
        dieselRate={data.dieselRate}
        fuelRatesMap={data.fuelRatesMap}
        currentMonth={data.currentMonth}
      />
    </div>
  );
}
