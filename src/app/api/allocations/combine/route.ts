import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi, isAdmin, canAccessPlant } from "@/lib/permissions";
import { ActivityLogger } from "@/lib/logger";
import { generateNextTripNo } from "@/lib/sequence";
import { ACTIVE_TRIP_STATUSES, TERMINAL_TRIP_STATUSES, LOCKED_TRIP_STATUSES } from "@/lib/constants";
import { ensureCurrentMonthFuelRate } from "@/lib/fuel-rate";
import { buildDirectRouteKmMaps, resolveRequestStandaloneKm } from "@/lib/route-distance";

async function validateRouteKmForTrip(routeId: number | null | undefined, reqIds: number[], plannedKmInput?: number) {
  if (!routeId && !(Number(plannedKmInput) > 0)) {
    return "Please select a Route Corridor with a valid KM distance before proceeding.";
  }
  const activeRoutes = await prisma.route.findMany({
    where: { active: 1 },
    select: {
      id: true,
      originLocationId: true,
      totalDistanceKm: true,
      stops: { select: { locationId: true, stopSequence: true, cumulativeDistanceKm: true } },
    },
  });
  const selectedRoute = routeId ? activeRoutes.find((r: any) => r.id === Number(routeId)) : null;
  if (routeId && (!selectedRoute || !(Number(selectedRoute.totalDistanceKm || 0) > 0)) && !(Number(plannedKmInput) > 0)) {
    return "Selected Route Corridor has 0 KM. Please update the Route KM before proceeding.";
  }
  if (reqIds.length === 0) return null;
  const maps = buildDirectRouteKmMaps(activeRoutes as any);
  const reqs = await prisma.vehicleRequest.findMany({
    where: { id: { in: reqIds } },
    select: {
      id: true,
      requestCode: true,
      fromLocationId: true,
      toLocationId: true,
      fromLocation: { select: { locationName: true } },
      toLocation: { select: { locationName: true } },
    },
  });
  const missing = reqs.filter(
    (r: any) => resolveRequestStandaloneKm(r.fromLocationId, r.toLocationId, maps, selectedRoute as any).source === "MISSING"
  );
  if (missing.length > 0) {
    const names = missing
      .map((r: any) => `${r.requestCode} (${r.fromLocation?.locationName || "?"} -> ${r.toLocation?.locationName || "?"})`)
      .join(", ");
    return `Route KM is missing for: ${names}. Please create/update the Route KM in Route Master before proceeding.`;
  }
  return null;
}

async function canUserManageTrip(user: any, tripId: number, requireFullOwnership = false): Promise<boolean> {
  if (isAdmin(user)) return true;
  if (!user.plantIds || user.plantIds.length === 0) return false;
  const trip = await prisma.deliveryTrip.findUnique({
    where: { id: tripId },
    include: {
      tripRequests: {
        include: { request: true },
      },
    },
  });
  if (!trip) return true;
  if (trip.tripRequests.length === 0) return true;
  if (requireFullOwnership) {
    // For destructive actions (reverse, discard, complete), user must have plant access to ALL requests in the trip
    return trip.tripRequests.every((tr: any) => !tr.request || canAccessPlant(user, tr.request.plantId));
  }
  return trip.tripRequests.some((tr: any) => tr.request && canAccessPlant(user, tr.request.plantId));
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi({ action: "allocate_trips" });
    if (auth.error) return auth.error;
    const user = auth.user;

    const body = await req.json();
    const { action } = body;

    const isDestructive = ["reverse", "discard", "complete"].includes(action);

    // Verify plant scope for any target trip IDs
    if (body.tripId && !(await canUserManageTrip(user, Number(body.tripId), isDestructive))) {
      return NextResponse.json(
        { success: false, message: "Forbidden: Plant access restricted for this trip." },
        { status: 403 }
      );
    }
    if (body.sourceTripId && !(await canUserManageTrip(user, Number(body.sourceTripId), isDestructive))) {
      return NextResponse.json(
        { success: false, message: "Forbidden: Plant access restricted for source trip." },
        { status: 403 }
      );
    }
    if (body.targetTripId && !(await canUserManageTrip(user, Number(body.targetTripId)))) {
      return NextResponse.json(
        { success: false, message: "Forbidden: Plant access restricted for target trip." },
        { status: 403 }
      );
    }

    // If specific request(s) are targeted, ensure non-admin user has access to their plants
    if (!isAdmin(user)) {
      const checkReqIds: number[] = [];
      if (body.requestId) checkReqIds.push(Number(body.requestId));
      if (Array.isArray(body.requestIds)) {
        for (const id of body.requestIds) {
          if (Number(id)) checkReqIds.push(Number(id));
        }
      }
      if (checkReqIds.length > 0) {
        const targetReqs = await prisma.vehicleRequest.findMany({
          where: { id: { in: checkReqIds } },
          select: { id: true, plantId: true },
        });
        const forbidden = targetReqs.some((r: { plantId: number }) => !canAccessPlant(user, r.plantId));
        if (forbidden) {
          return NextResponse.json(
            { success: false, message: "Forbidden: You cannot modify requests belonging to other plants." },
            { status: 403 }
          );
        }
      }
    }

    // Verify that dispatched, completed, or in-transit trips cannot be modified, reversed, or have cargo altered
    const modifyingActions = [
      "save-allocation",
      "update-trip",
      "add-request",
      "remove-request",
      "reorder",
      "transfer",
      "reverse",
      "discard",
      "dispatch-to-deck",
    ];

    if (modifyingActions.includes(action)) {
      const checkIds = [body.tripId, body.sourceTripId, body.targetTripId]
        .map(Number)
        .filter((n) => !isNaN(n) && n > 0);
      for (const checkTripId of checkIds) {
        const existingTrip = await prisma.deliveryTrip.findUnique({
          where: { id: checkTripId },
          select: { id: true, tripNo: true, status: true },
        });

        if (existingTrip && (LOCKED_TRIP_STATUSES as readonly string[]).includes(existingTrip.status)) {
          return NextResponse.json(
            {
              success: false,
              message: `Action '${action}' not allowed: Trip #${existingTrip.tripNo} is in '${existingTrip.status}' status and cannot be modified or reversed.`,
            },
            { status: 400 }
          );
        }
      }
    }

    switch (action) {
      case "create-empty": {
        const {
          vehicleId,
          driverId,
          routeId,
          adminRemarks,
          agreedCost,
          allocationMode,
          pickupVehicleNo,
          pickupVehicleType,
          pickupDriverName,
          pickupDriverMobile,
          pickupPartyName,
        } = body;
        const isPickup = allocationMode === "PICKUP";

        if (isPickup) {
          if (!pickupVehicleNo || !String(pickupVehicleNo).trim()) {
            return NextResponse.json({ success: false, message: "Pickup Vehicle Number is required." }, { status: 400 });
          }
        } else if (!vehicleId || !driverId) {
          return NextResponse.json({ success: false, message: "Vehicle and driver are required." }, { status: 400 });
        }

        let isAdhoc = false;
        let targetVeh: any = null;

        if (!isPickup) {
          // Verify vehicle is not already in an active trip
          const activeVehTrip = await prisma.deliveryTrip.findFirst({
            where: {
              vehicleId: Number(vehicleId),
              status: { in: [...ACTIVE_TRIP_STATUSES] },
            },
            select: { tripNo: true },
          });
          if (activeVehTrip) {
            return NextResponse.json(
              { success: false, message: `Vehicle is already assigned to active Trip #${activeVehTrip.tripNo}.` },
              { status: 400 }
            );
          }

          // Verify driver is not already in an active trip
          const activeDriverTrip = await prisma.deliveryTrip.findFirst({
            where: {
              driverId: Number(driverId),
              status: { in: [...ACTIVE_TRIP_STATUSES] },
            },
            select: { tripNo: true },
          });
          if (activeDriverTrip) {
            return NextResponse.json(
              { success: false, message: `Driver is already assigned to active Trip #${activeDriverTrip.tripNo}.` },
              { status: 400 }
            );
          }

          targetVeh = await prisma.vehicle.findUnique({
            where: { id: Number(vehicleId) },
            select: { id: true, ownershipType: true, paymentBasis: true },
          });
          isAdhoc = targetVeh?.ownershipType === "ADHOC" || targetVeh?.paymentBasis === "ADHOC";
        }

        let plannedKm = 0;
        if (!isPickup && routeId) {
          const r = await prisma.route.findUnique({ where: { id: Number(routeId) } });
          if (r?.totalDistanceKm) {
            plannedKm = Number(r.totalDistanceKm);
          }
        }

        const paymentBasis = isPickup ? "PICKUP" : isAdhoc ? "ADHOC" : (targetVeh?.paymentBasis || "KM_BASED");
        const costValue = isPickup
          ? 0
          : isAdhoc && agreedCost !== undefined && agreedCost !== null && agreedCost !== ""
          ? Number(agreedCost)
          : null;

        const currentFuel = await ensureCurrentMonthFuelRate();

        const { trip, tripNo } = await prisma.$transaction(async (tx: any) => {
          const tripNo = await generateNextTripNo(tx);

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
              status: "ASSIGNED",
              paymentBasis,
              dieselRateApplied: isAdhoc || isPickup ? null : currentFuel.dieselRate,
              totalTripCost: costValue,
              estimatedCost: costValue,
              actualCost: costValue,
              standardCost: costValue,
              adminRemarks: adminRemarks || null,
              plannedKm,
            },
            include: {
              vehicle: true,
              driver: true,
            },
          });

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

          return { trip: newTrip, tripNo };
        });

        await ActivityLogger.log("ALLOCATION", "COMBINE_CREATE", tripNo, `Created Combine Trip ${tripNo} (${isPickup ? "PICKUP" : isAdhoc ? "ADHOC" : "FLEET"})`, user.id);

        return NextResponse.json({ success: true, trip });
      }

      case "save-allocation": {
        const { tripId, routeId, plannedKm, requestIds, adminRemarks, agreedCost } = body;
        if (!tripId) {
          return NextResponse.json({ success: false, message: "Trip ID is required." }, { status: 400 });
        }

        const validRequestIds: number[] = Array.isArray(requestIds)
          ? requestIds.map(Number).filter((n) => !isNaN(n) && n > 0)
          : [];

        // Validate that any newly added requests are in an allocatable status (SUBMITTED/PENDING)
        if (validRequestIds.length > 0) {
          const currentLinked = await prisma.tripRequest.findMany({
            where: { tripId: Number(tripId) },
            select: { requestId: true },
          });
          const alreadyLinkedSet = new Set(currentLinked.map((c) => c.requestId));
          const newlyAddedIds = validRequestIds.filter((id) => !alreadyLinkedSet.has(id));
          if (newlyAddedIds.length > 0) {
            const newReqs = await prisma.vehicleRequest.findMany({
              where: { id: { in: newlyAddedIds } },
              select: { id: true, requestCode: true, status: true },
            });
            const invalidReq = newReqs.find((r) => r.status !== "SUBMITTED" && r.status !== "PENDING");
            if (invalidReq) {
              return NextResponse.json(
                {
                  success: false,
                  message: `Request ${invalidReq.requestCode} is in '${invalidReq.status}' state and cannot be added to this trip.`,
                },
                { status: 400 }
              );
            }
          }
        }

        const existingForCheck = await prisma.deliveryTrip.findUnique({
          where: { id: Number(tripId) },
          select: { allocationMode: true, paymentBasis: true, vehicle: { select: { ownershipType: true } } },
        });
        const isPickupCheck =
          existingForCheck?.allocationMode === "PICKUP" ||
          existingForCheck?.paymentBasis === "PICKUP";
        const isAdhocCheck =
          !isPickupCheck &&
          (existingForCheck?.paymentBasis === "ADHOC" ||
            existingForCheck?.vehicle?.ownershipType === "ADHOC" ||
            existingForCheck?.vehicle?.ownershipType === "ADHOC_HIRED");
        if (!isAdhocCheck && !isPickupCheck) {
          const kmError = await validateRouteKmForTrip(routeId ? Number(routeId) : null, validRequestIds, Number(plannedKm));
          if (kmError) {
            return NextResponse.json({ success: false, message: kmError }, { status: 400 });
          }
        }

        await prisma.$transaction(async (tx: any) => {
          // 1. Update Trip details
          const updateTripData: any = {};
          if (isPickupCheck) {
            updateTripData.routeId = null;
            updateTripData.plannedKm = 0;
            updateTripData.totalTripCost = 0;
            updateTripData.estimatedCost = 0;
            updateTripData.actualCost = 0;
            updateTripData.standardCost = 0;
            if (adminRemarks !== undefined) updateTripData.adminRemarks = adminRemarks;
          } else {
            if (routeId !== undefined) updateTripData.routeId = routeId ? Number(routeId) : null;
            if (plannedKm !== undefined) updateTripData.plannedKm = Number(plannedKm);
            if (adminRemarks !== undefined) updateTripData.adminRemarks = adminRemarks;
            if (agreedCost !== undefined && agreedCost !== null && agreedCost !== "") {
              updateTripData.totalTripCost = Number(agreedCost);
              updateTripData.estimatedCost = Number(agreedCost);
              updateTripData.actualCost = Number(agreedCost);
            }
          }

          await tx.deliveryTrip.update({
            where: { id: Number(tripId) },
            data: updateTripData,
          });

          // 2. Find currently linked requests to revert removed ones
          const currentTripRequests = await tx.tripRequest.findMany({
            where: { tripId: Number(tripId) },
            select: { requestId: true },
          });
          const currentReqIds = currentTripRequests.map((tr: { requestId: number }) => tr.requestId);

          // Requests to revert back to SUBMITTED
          const removedReqIds = currentReqIds.filter((id: number) => !validRequestIds.includes(id));
          if (removedReqIds.length > 0) {
            await tx.vehicleRequest.updateMany({
              where: { id: { in: removedReqIds } },
              data: { status: "SUBMITTED" },
            });
          }

          // 3. Delete existing trip requests and re-insert in the staged order with loading sequence
          await tx.tripRequest.deleteMany({
            where: { tripId: Number(tripId) },
          });

          if (validRequestIds.length > 0) {
            for (let idx = 0; idx < validRequestIds.length; idx++) {
              await tx.tripRequest.create({
                data: {
                  tripId: Number(tripId),
                  requestId: validRequestIds[idx],
                  loadingSequence: idx + 1,
                },
              });
            }

            // Mark all linked requests as ALLOCATED
            await tx.vehicleRequest.updateMany({
              where: { id: { in: validRequestIds } },
              data: { status: "ALLOCATED" },
            });
          }
        });

        await ActivityLogger.log(
          "ALLOCATION",
          "SAVE_ALLOCATION",
          `TRIP-${tripId}`,
          `Saved allocation for Trip #${tripId}: ${validRequestIds.length} request(s) committed.`,
          user.id
        );

        return NextResponse.json({
          success: true,
          message: "Allocation successfully saved.",
          requestCount: validRequestIds.length,
        });
      }

      case "update-trip": {
        const { tripId, routeId, plannedKm, adminRemarks, agreedCost } = body;
        const updateData: any = {};
        if (routeId !== undefined) updateData.routeId = routeId ? Number(routeId) : null;
        if (plannedKm !== undefined) updateData.plannedKm = Number(plannedKm);
        if (adminRemarks !== undefined) updateData.adminRemarks = adminRemarks;
        if (agreedCost !== undefined && agreedCost !== null && agreedCost !== "") {
          updateData.totalTripCost = Number(agreedCost);
          updateData.estimatedCost = Number(agreedCost);
          updateData.actualCost = Number(agreedCost);
        }

        const updated = await prisma.deliveryTrip.update({
          where: { id: Number(tripId) },
          data: updateData,
          include: {
            vehicle: true,
            driver: true,
            route: true,
          },
        });

        return NextResponse.json({ success: true, trip: updated });
      }

      case "add-request": {
        const { tripId, requestId } = body;

        await prisma.$transaction(async (tx: any) => {
          const currentCount = await tx.tripRequest.count({ where: { tripId: Number(tripId) } });

          await tx.tripRequest.create({
            data: {
              tripId: Number(tripId),
              requestId: Number(requestId),
              loadingSequence: currentCount + 1,
            },
          });

          await tx.vehicleRequest.update({
            where: { id: Number(requestId) },
            data: { status: "ALLOCATED" },
          });
        });

        return NextResponse.json({ success: true });
      }

      case "remove-request": {
        const { tripId, requestId } = body;

        await prisma.$transaction(async (tx: any) => {
          await tx.tripRequest.delete({
            where: {
              tripId_requestId: {
                tripId: Number(tripId),
                requestId: Number(requestId),
              },
            },
          });

          await tx.vehicleRequest.update({
            where: { id: Number(requestId) },
            data: { status: "SUBMITTED" },
          });
        });

        return NextResponse.json({ success: true });
      }

      case "reorder": {
        const { tripId, orderedRequestIds } = body;
        if (!Array.isArray(orderedRequestIds)) {
          return NextResponse.json({ success: false, message: "Invalid order." }, { status: 400 });
        }

        await prisma.$transaction(async (tx: any) => {
          for (let idx = 0; idx < orderedRequestIds.length; idx++) {
            const reqId = orderedRequestIds[idx];
            await tx.tripRequest.update({
              where: {
                tripId_requestId: {
                  tripId: Number(tripId),
                  requestId: Number(reqId),
                },
              },
              data: { loadingSequence: idx + 1 },
            });
          }
        });

        return NextResponse.json({ success: true, message: "Loading sequence saved." });
      }

      case "transfer": {
        const { sourceTripId, targetTripId, requestId } = body;

        await prisma.$transaction(async (tx: any) => {
          await tx.tripRequest.delete({
            where: {
              tripId_requestId: {
                tripId: Number(sourceTripId),
                requestId: Number(requestId),
              },
            },
          });

          const targetCount = await tx.tripRequest.count({ where: { tripId: Number(targetTripId) } });
          await tx.tripRequest.create({
            data: {
              tripId: Number(targetTripId),
              requestId: Number(requestId),
              loadingSequence: targetCount + 1,
            },
          });
        });

        return NextResponse.json({ success: true });
      }

      case "reverse":
      case "discard": {
        const { tripId } = body;
        const trip = await prisma.deliveryTrip.findUnique({
          where: { id: Number(tripId) },
          include: { tripRequests: true },
        });

        if (!trip) {
          return NextResponse.json({ error: "Trip not found" }, { status: 404 });
        }

        if ((TERMINAL_TRIP_STATUSES as readonly string[]).includes(trip.status)) {
          return NextResponse.json(
            { error: `Action Not Allowed: A ${trip.status.toLowerCase()} trip cannot be reversed.` },
            { status: 400 }
          );
        }

        const reqIds = trip.tripRequests.map((tr: { requestId: number }) => tr.requestId);

        await prisma.$transaction(async (tx: any) => {
          // Revert all linked requests back to SUBMITTED
          if (reqIds.length > 0) {
            await tx.vehicleRequest.updateMany({
              where: { id: { in: reqIds } },
              data: { status: "SUBMITTED" },
            });
          }

          // Delete associated gate passes, reconciliations, and trip requests
          await tx.tripGatePass.deleteMany({
            where: { tripId: Number(tripId) },
          });
          await tx.tripReconciliation.deleteMany({
            where: { tripId: Number(tripId) },
          });
          await tx.tripRequest.deleteMany({
            where: { tripId: Number(tripId) },
          });

          // Delete the trip record
          await tx.deliveryTrip.delete({
            where: { id: Number(tripId) },
          });

          // Release vehicle if no other active trip
          if (trip.vehicleId) {
            const activeVehTrips = await tx.deliveryTrip.count({
              where: {
                vehicleId: trip.vehicleId,
                status: { in: [...ACTIVE_TRIP_STATUSES] },
              },
            });
            if (activeVehTrips === 0) {
              await tx.vehicle.update({
                where: { id: trip.vehicleId },
                data: { status: "AVAILABLE" },
              });
            }
          }

          // Release driver if no other active trip
          if (trip.driverId) {
            const activeDriverTrips = await tx.deliveryTrip.count({
              where: {
                driverId: trip.driverId,
                status: { in: [...ACTIVE_TRIP_STATUSES] },
              },
            });
            if (activeDriverTrips === 0) {
              await tx.driver.update({
                where: { id: trip.driverId },
                data: { status: "AVAILABLE" },
              });
            }
          }
        });

        await ActivityLogger.log(
          "ALLOCATION",
          "DISCARD_TRIP",
          trip.tripNo,
          `Discarded/Reversed Trip #${trip.id} and reverted ${reqIds.length} request(s) back to SUBMITTED status`,
          user.id
        );

        return NextResponse.json({ success: true, message: "Trip reversed successfully" });
      }

      case "complete": {
        const { tripId } = body;
        if (!tripId) {
          return NextResponse.json({ success: false, message: "Trip ID is required." }, { status: 400 });
        }

        const trip = await prisma.deliveryTrip.findUnique({
          where: { id: Number(tripId) },
          include: { tripRequests: true, vehicle: { select: { ownershipType: true } } },
        });

        if (!trip) {
          return NextResponse.json({ success: false, message: "Trip not found." }, { status: 404 });
        }

        if (["COMPLETED", "FINALIZED", "CLOSED", "CANCELLED", "RECONCILED"].includes(trip.status)) {
          return NextResponse.json(
            { success: false, message: `Trip #${trip.tripNo} cannot be completed from '${trip.status}' status.` },
            { status: 400 }
          );
        }

        const reqIds = trip.tripRequests.map((tr: { requestId: number }) => tr.requestId);
        const isAdhocComplete =
          trip.paymentBasis === "ADHOC" ||
          trip.vehicle?.ownershipType === "ADHOC" ||
          trip.vehicle?.ownershipType === "ADHOC_HIRED";
        if (!isAdhocComplete) {
          const kmError = await validateRouteKmForTrip(trip.routeId, reqIds, Number(trip.plannedKm || 0));
          if (kmError) {
            return NextResponse.json({ success: false, message: kmError }, { status: 400 });
          }
        }

        await prisma.$transaction(async (tx: any) => {
          await tx.deliveryTrip.update({
            where: { id: Number(tripId) },
            data: {
              status: "COMPLETED",
              completedBy: user.id,
              completedAt: new Date(),
            },
          });

          // Mark all linked requests COMPLETED
          if (reqIds.length > 0) {
            await tx.vehicleRequest.updateMany({
              where: { id: { in: reqIds } },
              data: { status: "COMPLETED" },
            });
          }

          // Release vehicle & driver if no other active trips exist
          if (trip.vehicleId) {
            const activeVehTrips = await tx.deliveryTrip.count({
              where: {
                vehicleId: trip.vehicleId,
                id: { not: Number(tripId) },
                status: { in: [...ACTIVE_TRIP_STATUSES] },
              },
            });
            if (activeVehTrips === 0) {
              await tx.vehicle.update({
                where: { id: trip.vehicleId },
                data: { status: "AVAILABLE" },
              });
            }
          }
          if (trip.driverId) {
            const activeDriverTrips = await tx.deliveryTrip.count({
              where: {
                driverId: trip.driverId,
                id: { not: Number(tripId) },
                status: { in: [...ACTIVE_TRIP_STATUSES] },
              },
            });
            if (activeDriverTrips === 0) {
              await tx.driver.update({
                where: { id: trip.driverId },
                data: { status: "AVAILABLE" },
              });
            }
          }
        });

        await ActivityLogger.log("TRIPS", "COMPLETE_TRIP", trip.tripNo, `Marked trip ${trip.tripNo} as COMPLETED`, user.id);

        return NextResponse.json({ success: true, message: `Trip ${trip.tripNo} completed successfully.` });
      }

      default:
        return NextResponse.json({ success: false, message: "Invalid action." }, { status: 400 });
    }
  } catch (err: any) {
    console.error("Combine allocation error:", err);
    return NextResponse.json({ success: false, message: err?.message || "Operation failed." }, { status: 500 });
  }
}
