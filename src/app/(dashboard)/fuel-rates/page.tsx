import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/permission-utils";
import { ensureCurrentMonthFuelRate } from "@/lib/fuel-rate";
import { FuelRateManager } from "@/components/fuel-rates/FuelRateManager";

export default async function FuelRatesPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!can(user, "manage_fuel_rates")) redirect("/");
  await ensureCurrentMonthFuelRate();

  let rates: any[] = [];
  try {
    const rawRates = await prisma.monthlyFuelRate.findMany({
      orderBy: { periodMonth: "desc" },
    });
    rates = rawRates.map((r: any) => ({
      id: r.id,
      periodMonth: r.periodMonth,
      dieselRate: Number(r.dieselRate),
      isLocked: r.isLocked,
      notes: r.notes,
      createdAt: r.createdAt?.toISOString(),
      updatedAt: r.updatedAt?.toISOString(),
    }));
  } catch (err) {
    console.error("Failed to load fuel rates:", err);
  }

  return <FuelRateManager initialRates={rates} />;
}
