import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi, isAdmin } from "@/lib/permissions";

function buildDateRangeWhere(dateRange: string | null) {
  if (!dateRange) return undefined;
  const slNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Colombo" }));
  const y = slNow.getFullYear();
  const m = slNow.getMonth() + 1;
  const d = slNow.getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  const fmt = (dt: Date) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;

  let startStr = "";
  let endStr = "";

  if (dateRange === "today") {
    startStr = endStr = `${y}-${pad(m)}-${pad(d)}`;
  } else if (dateRange === "this_week") {
    const dow = slNow.getDay() || 7;
    const mon = new Date(y, m - 1, d - dow + 1);
    startStr = fmt(mon);
    endStr = `${y}-${pad(m)}-${pad(d)}`;
  } else if (dateRange === "last_week") {
    const dow = slNow.getDay() || 7;
    const lastMon = new Date(y, m - 1, d - dow + 1 - 7);
    const lastSun = new Date(y, m - 1, d - dow);
    startStr = fmt(lastMon);
    endStr = fmt(lastSun);
  } else if (dateRange === "this_month") {
    const lastDay = new Date(y, m, 0).getDate();
    startStr = `${y}-${pad(m)}-01`;
    endStr = `${y}-${pad(m)}-${pad(lastDay)}`;
  } else if (dateRange === "last_month") {
    const first = new Date(y, m - 2, 1);
    const last = new Date(y, m - 1, 0);
    startStr = fmt(first);
    endStr = fmt(last);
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
    const auth = await authorizeApi({ action: "view_trips" });
    if (auth.error) return auth.error;
    const user = auth.user;

    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get("status") || "ALL";
    const query = (searchParams.get("q") || "").trim();
    const plantCode = (searchParams.get("plant") || "").trim();
    const dateRange = searchParams.get("dateRange");
    const exportMode = searchParams.get("exportMode"); // "filtered" | "full"

    const baseWhere: any = {};

    if (!isAdmin(user)) {
      if (!user.plantIds || user.plantIds.length === 0) {
        baseWhere.id = -1;
      } else {
        baseWhere.tripRequests = {
          some: {
            request: {
              plantId: { in: user.plantIds },
            },
          },
        };
      }
    }

    const andClauses: any[] = [];
    if (exportMode !== "full") {
      const createdRange = buildDateRangeWhere(dateRange);
      if (createdRange) {
        andClauses.push({ createdAt: createdRange });
      }
      if (plantCode) {
        andClauses.push({
          tripRequests: {
            some: {
              request: {
                plant: { code: plantCode },
              },
            },
          },
        });
      }
      if (query) {
        andClauses.push({
          OR: [
            { tripNo: { contains: query, mode: "insensitive" } },
            { pickupVehicleNo: { contains: query, mode: "insensitive" } },
            { pickupDriverName: { contains: query, mode: "insensitive" } },
            { pickupPartyName: { contains: query, mode: "insensitive" } },
            { vehicle: { vehicleNumber: { contains: query, mode: "insensitive" } } },
            { driver: { name: { contains: query, mode: "insensitive" } } },
            { route: { routeName: { contains: query, mode: "insensitive" } } },
            {
              tripRequests: {
                some: {
                  request: {
                    OR: [
                      { requestCode: { contains: query, mode: "insensitive" } },
                      { invoiceNumbers: { contains: query, mode: "insensitive" } },
                    ],
                  },
                },
              },
            },
          ],
        });
      }
    }

    const filterWhereWithoutStatus: any =
      andClauses.length > 0 ? { ...baseWhere, AND: andClauses } : { ...baseWhere };

    const where: any = { ...filterWhereWithoutStatus };
    if (exportMode !== "full" && status && status !== "ALL") {
      if (status === "ALLOCATED") {
        where.status = { in: ["ASSIGNED", "ALLOCATED"] };
      } else if (status === "DISPATCHED") {
        where.status = { in: ["DISPATCHED", "READY_FOR_LOADING", "GATE_PASS_ISSUED", "IN_TRANSIT"] };
      } else if (status === "COMPLETED") {
        where.status = { in: ["COMPLETED", "RECONCILED", "FINALIZED", "CLOSED"] };
      } else {
        where.status = status;
      }
    }

    const pageSizeParam = searchParams.get("pageSize") || searchParams.get("limit");
    const pageParam = searchParams.get("page");
    const pageSize = Math.min(200, Math.max(10, parseInt(pageSizeParam || "50", 10) || 50));
    const page = Math.max(1, parseInt(pageParam || "1", 10) || 1);
    const skip = (page - 1) * pageSize;

    const tripInclude = {
      vehicle: true,
      driver: true,
      route: true,
      tripRequests: {
        include: {
          request: {
            include: {
              plant: true,
              fromLocation: true,
              toLocation: true,
            },
          },
        },
        orderBy: { loadingSequence: "asc" as const },
      },
    };

    if (exportMode === "filtered" || exportMode === "full") {
      const exportTrips = await prisma.deliveryTrip.findMany({
        where: exportMode === "full" ? baseWhere : where,
        orderBy: { id: "desc" },
        include: tripInclude,
      });
      return NextResponse.json({
        status: "success",
        data: exportTrips,
        totalCount: exportTrips.length,
      });
    }

    const [trips, totalCount, allFilteredCount, allocatedCount, completedCount, allCount] =
      await Promise.all([
        prisma.deliveryTrip.findMany({
          where,
          take: pageSize,
          skip,
          orderBy: { id: "desc" },
          include: tripInclude,
        }),
        prisma.deliveryTrip.count({ where }),
        prisma.deliveryTrip.count({ where: filterWhereWithoutStatus }),
        prisma.deliveryTrip.count({
          where: {
            ...filterWhereWithoutStatus,
            status: { in: ["ASSIGNED", "ALLOCATED"] },
          },
        }),
        prisma.deliveryTrip.count({
          where: {
            ...filterWhereWithoutStatus,
            status: { in: ["COMPLETED", "RECONCILED", "FINALIZED", "CLOSED"] },
          },
        }),
        prisma.deliveryTrip.count({ where: baseWhere }),
      ]);

    return NextResponse.json({
      status: "success",
      data: trips,
      totalCount,
      allFilteredCount,
      allocatedCount,
      completedCount,
      allCount,
      page,
      pageSize,
    });
  } catch (error: any) {
    console.error("Fetch trips error:", error);
    return NextResponse.json(
      { status: "error", message: error?.message || "Failed to fetch trips" },
      { status: 500 }
    );
  }
}
