import React from "react";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { hasFgAccess, hasShuttleAccess } from "@/lib/permission-utils";
import { can, isAdmin } from "@/lib/permissions";
import { getReportsInitialData } from "@/lib/reports-data";
import { CostOperationReportsClient } from "@/components/reports/CostOperationReportsClient";

export const metadata = {
  title: "Fixed Fleet Cost Reports | STR-VMS",
  description: "Monthly fixed lease settlements, mileage thresholds, trip cost shares, and plant allocations.",
};

export default async function FixedFleetReportsPage() {
  const user = await getSession();
  if (!user) {
    redirect("/login");
  }
  if (!hasFgAccess(user)) redirect(hasShuttleAccess(user) ? "/shuttle/gate" : "/login");
  if (!isAdmin(user) && !can(user, "view_cost_reports")) redirect("/");

  const data = await getReportsInitialData(user);

  return (
    <div className="w-full">
      <CostOperationReportsClient
        operationType="FIXED"
        title="Fixed Fleet Cost Analysis & Reports"
        description="Contractual monthly lease settlements, mileage limits, and trip cost shares"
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
