import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/permissions";
import { isAdmin, canAccessPlant } from "@/lib/permission-utils";
import { ActivityLogger } from "@/lib/logger";
import { generateNextTripNo } from "@/lib/sequence";
import { ensureCurrentMonthFuelRate } from "@/lib/fuel-rate";

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi({ action: "allocate_trips" });
    if (auth.error) return auth.error;
    const user = auth.user;

    const {
      requestId,
      requestIds,
      vehicleId,
      driverId,
      routeId,
      plannedKm,
      adminRemarks,
      agreedCost,
      allocationMode,
      pickupVehicleNo,
      pickupVehicleType,
      pickupDriverName,
      pickupDriverMobile,
      pickupPartyName,
    } = await req.json();

    const isPickup = allocationMode === "PICKUP";

    const targetRequestIds: number[] = Array.isArray(requestIds) && requestIds.length > 0
      ? requestIds.map(Number).filter((n) => !isNaN(n) && n > 0)
      : requestId
      ? [Number(requestId)]
      : [];

    if (targetRequestIds.length === 0) {
      return NextResponse.json({ success: false, message: "At least one request is required." }, { status: 400 });
    }
    if (!isPickup && !routeId) {
      return NextResponse.json({ success: false, message: "Route is required." }, { status: 400 });
    }
    if (isPickup) {
      if (!pickupVehicleNo || !String(pickupVehicleNo).trim()) {
        return NextResponse.json({ success: false, message: "Pickup Vehicle Number is required." }, { status: 400 });
      }
    } else if (!vehicleId || !driverId) {
      return NextResponse.json({ success: false, message: "Vehicle and driver are required." }, { status: 400 });
    }

    // Verify ownership and allocatable status of target requests
    const existingRequests = await prisma.vehicleRequest.findMany({
      where: { id: { in: targetRequestIds } },
      select: { id: true, plantId: true, status: true, requestCode: true },
    });

    if (existingRequests.length !== targetRequestIds.length) {
      return NextResponse.json({ success: false, message: "One or more requests could not be found." }, { status: 404 });
    }

    for (const r of existingRequests) {
      if (!isAdmin(user) && !canAccessPlant(user, r.plantId)) {
        return NextResponse.json(
          { success: false, message: `Unauthorized: You do not have access to plant for request ${r.requestCode}` },
          { status: 403 }
        );
      }
      if (r.status !== "SUBMITTED" && r.status !== "PENDING") {
        return NextResponse.json(
          { success: false, message: `Request ${r.requestCode} is in '${r.status}' state and cannot be allocated.` },
          { status: 400 }
        );
      }
    }

    // Execute all mutations atomically in a single transaction
    const trip = await prisma.$transaction(async (tx: any) => {
      let targetVeh: any = null;
      let targetDriver: any = null;
      let isAdhoc = false;

      if (!isPickup) {
        // Check vehicle and driver availability to prevent double-allocation
        targetVeh = await tx.vehicle.findUnique({
          where: { id: Number(vehicleId) },
          select: { id: true, status: true, vehicleNumber: true, paymentBasis: true, ownershipType: true },
        });
        if (!targetVeh || targetVeh.status !== "AVAILABLE") {
          throw new Error(`Vehicle ${targetVeh?.vehicleNumber || vehicleId} is not available (current status: '${targetVeh?.status || "UNKNOWN"}').`);
        }

        targetDriver = await tx.driver.findUnique({
          where: { id: Number(driverId) },
          select: { id: true, status: true, name: true },
        });
        if (!targetDriver || targetDriver.status !== "AVAILABLE") {
          throw new Error(`Driver ${targetDriver?.name || driverId} is not available (current status: '${targetDriver?.status || "UNKNOWN"}').`);
        }
        isAdhoc = targetVeh.ownershipType === "ADHOC" || targetVeh.paymentBasis === "ADHOC";
      }

      const paymentBasis = isPickup ? "PICKUP" : isAdhoc ? "ADHOC" : (targetVeh.paymentBasis || "KM_BASED");
      const costValue = isPickup
        ? 0
        : isAdhoc && agreedCost !== undefined && agreedCost !== null && agreedCost !== ""
        ? Number(agreedCost)
        : null;

      const tripNo = await generateNextTripNo(tx);
      const currentFuel = await ensureCurrentMonthFuelRate();

      const newTrip = await tx.deliveryTrip.create({
        data: {
          tripNo,
          vehicleId: isPickup ? null : Number(vehicleId),
          driverId: isPickup ? null : Number(driverId),
          allocationMode: isPickup ? "PICKUP" : isAdhoc ? "ADHOC" : "FLEET",
          pickupVehicleNo: isPickup ? String(pickupVehicleNo).trim().toUpperCase() : null,
          pickupVehicleType: isPickup && pickupVehicleType ? String(pickupVehicleType).trim() : null,
          pickupDriverName: isPickup && pickupDriverName ? String(pickupDriverName).trim() : null,
          pickupDriverMobile: isPickup && pickupDriverMobile ? String(pickupDriverMobile).trim() : null,
          pickupPartyName: isPickup && pickupPartyName ? String(pickupPartyName).trim() : null,
          routeId: routeId ? Number(routeId) : null,
          plannedKm: isPickup ? 0 : plannedKm ? Number(plannedKm) : 0,
          status: "ASSIGNED",
          paymentBasis,
          dieselRateApplied: isAdhoc || isPickup ? null : currentFuel.dieselRate,
          totalTripCost: costValue,
          estimatedCost: costValue,
          actualCost: costValue,
          standardCost: costValue,
          adminRemarks: adminRemarks || null,
          tripRequests: {
            create: targetRequestIds.map((id, index) => ({
              requestId: id,
              loadingSequence: index + 1,
            })),
          },
        },
        include: {
          vehicle: true,
          driver: true,
        },
      });

      // Update Requests status to ALLOCATED
      await tx.vehicleRequest.updateMany({
        where: { id: { in: targetRequestIds } },
        data: { status: "ALLOCATED" },
      });

      // Update Vehicle & Driver Status (skip for external Pickup)
      if (!isPickup) {
        await tx.vehicle.update({
          where: { id: Number(vehicleId) },
          data: { status: "ALLOCATED" },
        });

        await tx.driver.update({
          where: { id: Number(driverId) },
          data: { status: "ON_TRIP" },
        });
      }

      return newTrip;
    });

    const vehLabel = trip.vehicle?.vehicleNumber || trip.pickupVehicleNo || "PICKUP";
    const driverLabel = trip.driver?.name || trip.pickupDriverName || "External Driver";

    await ActivityLogger.log(
      "ALLOCATION",
      targetRequestIds.length > 1 ? "COMBINE_ALLOCATE" : "SINGLE_ALLOCATE",
      trip.tripNo,
      `Allocated Request(s) [${targetRequestIds.join(", ")}] to Trip ${trip.tripNo} (${trip.allocationMode}) | Vehicle: ${vehLabel} | Driver: ${driverLabel}`,
      user.id
    );

    return NextResponse.json({ success: true, trip });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "An internal error occurred while allocating request." },
      { status: 400 }
    );
  }
}
