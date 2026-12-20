import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi, isAdmin, canAccessPlant } from "@/lib/permissions";
import { getTripLockConfig } from "@/lib/trip-locks";
import { ActivityLogger } from "@/lib/logger";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeApi({ action: "enter_odometer" });
    if (auth.error) return auth.error;
    const user = auth.user;

    const resolvedParams = await params;
    const tripId = parseInt(resolvedParams.id, 10);
    if (!tripId || isNaN(tripId)) {
      return NextResponse.json(
        { success: false, message: "Invalid trip ID." },
        { status: 400 }
      );
    }

    const trip = await prisma.deliveryTrip.findUnique({
      where: { id: tripId },
      include: {
        tripRequests: {
          include: { request: { select: { plantId: true } } },
        },
      },
    });

    if (!trip) {
      return NextResponse.json(
        { success: false, message: "Delivery Trip not found." },
        { status: 404 }
      );
    }

    // Plant scoping for non-admin users (deny if no plants assigned)
    if (!isAdmin(user)) {
      if (!user.plantIds || user.plantIds.length === 0) {
        return NextResponse.json(
          { success: false, message: "Forbidden: No plant access assigned." },
          { status: 403 }
        );
      }
      const hasPlantAccess = trip.tripRequests.some(
        (tr: any) => tr.request && canAccessPlant(user, tr.request.plantId)
      );
      if (!hasPlantAccess && trip.tripRequests.length > 0) {
        return NextResponse.json(
          { success: false, message: "Forbidden: You do not have plant access to this trip." },
          { status: 403 }
        );
      }
    }

    if (trip.status === "CANCELLED") {
      return NextResponse.json(
        { success: false, message: "Cannot update Actual KM on a cancelled trip." },
        { status: 400 }
      );
    }

    if (trip.allocationMode === "PICKUP" || trip.paymentBasis === "PICKUP") {
      return NextResponse.json(
        { success: false, message: "External Pickup trips are dispatch records only and do not track KM or costing." },
        { status: 400 }
      );
    }

    // Month-End Lock Protection
    const lockConfig = await getTripLockConfig();
    const refRaw = trip.completedAt || trip.updatedAt || trip.createdAt;
    if (refRaw) {
      const refDate = new Date(refRaw);
      if (!isNaN(refDate.getTime())) {
        const tripMonth = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Colombo",
          year: "numeric",
          month: "2-digit",
        }).format(refDate);
        if (lockConfig.lockedMonths.includes(tripMonth)) {
          return NextResponse.json(
            {
              success: false,
              message: `Month ${tripMonth} is locked (Month-End Protection). Actual KM cannot be modified.`,
            },
            { status: 400 }
          );
        }
      }
    }

    const body = await request.json().catch(() => ({}));
    const { actualKm, varianceReason } = body;

    // Allow clearing Actual KM back to null (uses Route KM)
    if (actualKm === null || actualKm === "") {
      const updated = await prisma.deliveryTrip.update({
        where: { id: tripId },
        data: {
          actualKm: null,
          varianceKm: null,
          varianceReason: null,
        },
      });
      await ActivityLogger.log(
        "TRIPS",
        "CLEAR_ACTUAL_KM",
        `TRIP-${tripId}`,
        `Cleared Actual KM for Trip #${trip.tripNo} (reverted to Route KM: ${Number(trip.plannedKm || 0).toFixed(1)} KM)`,
        user.id
      );
      return NextResponse.json({
        success: true,
        message: "Actual KM cleared; trip now uses Route KM.",
        trip: JSON.parse(JSON.stringify(updated)),
      });
    }

    const parsedKm = Number(actualKm);
    if (isNaN(parsedKm) || parsedKm <= 0) {
      return NextResponse.json(
        { success: false, message: "Actual KM must be a positive number." },
        { status: 400 }
      );
    }

    const plannedKm = Number(trip.plannedKm || 0);
    const varianceKm = Number((parsedKm - plannedKm).toFixed(2));
    const cleanReason =
      typeof varianceReason === "string" && varianceReason.trim()
        ? varianceReason.trim().slice(0, 255)
        : null;

    const updated = await prisma.deliveryTrip.update({
      where: { id: tripId },
      data: {
        actualKm: parsedKm,
        varianceKm,
        varianceReason: cleanReason,
      },
    });

    await ActivityLogger.log(
      "TRIPS",
      "UPDATE_ACTUAL_KM",
      `TRIP-${tripId}`,
      `Updated Actual KM for Trip #${trip.tripNo} to ${parsedKm.toFixed(1)} KM (Route: ${plannedKm.toFixed(1)} KM, Variance: ${varianceKm >= 0 ? "+" : ""}${varianceKm.toFixed(1)} KM)${cleanReason ? ` — Reason: ${cleanReason}` : ""}`,
      user.id
    );

    return NextResponse.json({
      success: true,
      message: "Actual KM updated successfully.",
      trip: JSON.parse(JSON.stringify(updated)),
    });
  } catch (error: any) {
    console.error("Update Actual KM error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to update Actual KM." },
      { status: 500 }
    );
  }
}
