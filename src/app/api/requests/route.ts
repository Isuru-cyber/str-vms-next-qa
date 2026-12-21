import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/permissions";
import { isAdmin, can, hasFgAccess } from "@/lib/permission-utils";

function buildRequestDateRangeWhere(range: string | null) {
  if (!range || range === "all") return undefined;
  const slNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Colombo" }));
  const y = slNow.getFullYear();
  const m = slNow.getMonth() + 1;
  const d = slNow.getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  const fmt = (dt: Date) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;

  let startStr = "";
  let endStr = "";

  if (range === "today") {
    startStr = endStr = `${y}-${pad(m)}-${pad(d)}`;
  } else if (range === "this_week") {
    const dow = slNow.getDay() || 7;
    const mon = new Date(y, m - 1, d - dow + 1);
    const sun = new Date(y, m - 1, d - dow + 7);
    startStr = fmt(mon);
    endStr = fmt(sun);
  } else if (range === "last_week") {
    const dow = slNow.getDay() || 7;
    const lastMon = new Date(y, m - 1, d - dow + 1 - 7);
    const lastSun = new Date(y, m - 1, d - dow);
    startStr = fmt(lastMon);
    endStr = fmt(lastSun);
  } else if (range === "this_month") {
    const lastDay = new Date(y, m, 0).getDate();
    startStr = `${y}-${pad(m)}-01`;
    endStr = `${y}-${pad(m)}-${pad(lastDay)}`;
  } else if (range === "last_month") {
    const first = new Date(y, m - 2, 1);
    const last = new Date(y, m - 1, 0);
    startStr = fmt(first);
    endStr = fmt(last);
  } else if (range === "this_year") {
    startStr = `${y}-01-01`;
    endStr = `${y}-12-31`;
  } else {
    return undefined;
  }

  return {
    gte: new Date(`${startStr}T00:00:00.000+05:30`),
    lte: new Date(`${endStr}T23:59:59.999+05:30`),
  };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    const user = auth.user;

    if (!hasFgAccess(user)) {
      return NextResponse.json({ status: "error", message: "Forbidden" }, { status: 403 });
    }

    const isManagement = isAdmin(user) || can(user, "allocate_trips");
    const baseWhere: any = {};
    if (!isManagement) {
      baseWhere.requesterId = user.id;
    } else if (!isAdmin(user)) {
      if (!user.plantIds || user.plantIds.length === 0) {
        baseWhere.id = -1;
      } else {
        baseWhere.plantId = { in: user.plantIds };
      }
    }

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    const plant = (searchParams.get("plant") || "").trim();
    const operation = (searchParams.get("operation") || "").trim();
    const status = (searchParams.get("status") || "").trim();
    const dateRange = searchParams.get("dateRange");
    const exportMode = searchParams.get("exportMode"); // "filtered" | "full"

    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const pageSize = Math.min(200, Math.max(10, parseInt(searchParams.get("pageSize") || "50", 10) || 50));
    const skip = (page - 1) * pageSize;

    const andClauses: any[] = [];

    if (exportMode !== "full") {
      if (plant) {
        andClauses.push({
          plant: { OR: [{ code: plant }, { name: plant }] },
        });
      }
      if (operation) {
        andClauses.push({
          operation: { OR: [{ name: operation }, { code: operation }] },
        });
      }
      if (status) {
        if (status === "SUBMITTED") {
          andClauses.push({ status: { in: ["SUBMITTED", "UNDER REVIEW", "PENDING"] } });
        } else if (status === "ALLOCATED") {
          andClauses.push({ status: { in: ["ALLOCATED", "ASSIGNED"] } });
        } else if (status === "DISPATCHED") {
          andClauses.push({ status: { in: ["DISPATCHED", "IN TRANSIT", "READY_FOR_LOADING"] } });
        } else if (status === "COMPLETED") {
          andClauses.push({ status: { in: ["COMPLETED", "FINALIZED", "CLOSED"] } });
        } else if (status === "CANCELLED_REJECTED") {
          andClauses.push({ status: { in: ["CANCELLED", "REJECTED"] } });
        } else {
          andClauses.push({ status });
        }
      }

      const dateFilter = buildRequestDateRangeWhere(dateRange);
      if (dateFilter) {
        andClauses.push({
          OR: [
            { requiredDate: dateFilter },
            { AND: [{ requiredDate: null }, { createdAt: dateFilter }] },
          ],
        });
      }

      if (q) {
        andClauses.push({
          OR: [
            { requestCode: { contains: q, mode: "insensitive" } },
            { itemDescription: { contains: q, mode: "insensitive" } },
            { invoiceNumbers: { contains: q, mode: "insensitive" } },
            { fromLocation: { locationName: { contains: q, mode: "insensitive" } } },
            { toLocation: { locationName: { contains: q, mode: "insensitive" } } },
            { toLocation: { code: { contains: q, mode: "insensitive" } } },
            { requester: { name: { contains: q, mode: "insensitive" } } },
            {
              tripRequests: {
                some: {
                  trip: {
                    OR: [
                      { tripNo: { contains: q, mode: "insensitive" } },
                      { pickupVehicleNo: { contains: q, mode: "insensitive" } },
                      { pickupDriverName: { contains: q, mode: "insensitive" } },
                      { pickupPartyName: { contains: q, mode: "insensitive" } },
                      { vehicle: { vehicleNumber: { contains: q, mode: "insensitive" } } },
                      { driver: { name: { contains: q, mode: "insensitive" } } },
                      { route: { routeCode: { contains: q, mode: "insensitive" } } },
                    ],
                  },
                },
              },
            },
          ],
        });
      }
    }

    const where = andClauses.length > 0 ? { ...baseWhere, AND: andClauses } : { ...baseWhere };

    const includeRelations = {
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
    };

    if (exportMode === "filtered" || exportMode === "full") {
      const exportRows = await prisma.vehicleRequest.findMany({
        where: exportMode === "full" ? baseWhere : where,
        orderBy: [{ requiredDate: "desc" }, { id: "desc" }],
        include: includeRelations,
      });
      return NextResponse.json({
        status: "success",
        data: exportRows,
        totalCount: exportRows.length,
      });
    }

    const [requests, totalCount, allCount] = await Promise.all([
      prisma.vehicleRequest.findMany({
        where,
        take: pageSize,
        skip,
        orderBy: [{ requiredDate: "desc" }, { id: "desc" }],
        include: includeRelations,
      }),
      prisma.vehicleRequest.count({ where }),
      prisma.vehicleRequest.count({ where: baseWhere }),
    ]);

    return NextResponse.json({
      status: "success",
      data: requests,
      totalCount,
      allCount,
      page,
      pageSize,
    });
  } catch (error: any) {
    console.error("[GET /api/requests] Error:", error);
    return NextResponse.json(
      { status: "error", message: error?.message || "Failed to fetch requests" },
      { status: 500 }
    );
  }
}
