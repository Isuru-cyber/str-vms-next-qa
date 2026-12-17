import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/permissions";
import { can, isAdmin } from "@/lib/permission-utils";

export async function GET() {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    const user = auth.user;

    if (!isAdmin(user) && !can(user, "view_shuttle") && !can(user, "shuttle_gate_capture")) {
      return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    }

    const locations = await prisma.shuttleLocation.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });

    return NextResponse.json({ success: true, locations });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    if (!isAdmin(auth.user)) {
      return NextResponse.json({ success: false, message: "Admin access required" }, { status: 403 });
    }

    const body = await req.json();
    const code = String(body.code || "").trim().toUpperCase();
    const name = String(body.name || "").trim();
    if (!code || !name) {
      return NextResponse.json({ success: false, message: "Code and Name are required." }, { status: 400 });
    }

    const created = await prisma.shuttleLocation.create({
      data: {
        code,
        name,
        address: body.address ? String(body.address).trim() : null,
        expectedTransitMins: Number(body.expectedTransitMins) || 30,
        maxBayMins: Number(body.maxBayMins) || 60,
        sortOrder: Number(body.sortOrder) || 0,
        active: 1,
      },
    });

    return NextResponse.json({ success: true, location: created });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || "Failed to create point" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    if (!isAdmin(auth.user)) {
      return NextResponse.json({ success: false, message: "Admin access required" }, { status: 403 });
    }

    const body = await req.json();
    const id = Number(body.id);
    if (!id) {
      return NextResponse.json({ success: false, message: "Location ID is required." }, { status: 400 });
    }

    const updateData: any = {};
    if (body.code !== undefined) updateData.code = String(body.code).trim().toUpperCase();
    if (body.name !== undefined) updateData.name = String(body.name).trim();
    if (body.address !== undefined) updateData.address = body.address ? String(body.address).trim() : null;
    if (body.expectedTransitMins !== undefined) updateData.expectedTransitMins = Number(body.expectedTransitMins) || 30;
    if (body.maxBayMins !== undefined) updateData.maxBayMins = Number(body.maxBayMins) || 60;
    if (body.sortOrder !== undefined) updateData.sortOrder = Number(body.sortOrder) || 0;
    if (body.active !== undefined) updateData.active = Number(body.active) === 1 ? 1 : 0;

    const updated = await prisma.shuttleLocation.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({ success: true, location: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || "Failed to update point" }, { status: 500 });
  }
}
