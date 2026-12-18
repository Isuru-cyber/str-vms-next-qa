import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/permissions";
import { isAdmin, canManageRole } from "@/lib/permission-utils";

export async function GET() {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    if (!isAdmin(auth.user)) {
      return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    }

    const [settingsRows, shuttleUsers, roles] = await Promise.all([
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
          role: { select: { id: true, code: true, name: true } },
          plants: { select: { plantId: true } },
        },
      }),
      prisma.role.findMany({ orderBy: { id: "asc" } }),
    ]);

    const settings: Record<string, string> = {};
    for (const s of settingsRows) settings[s.settingKey] = s.settingValue;

    return NextResponse.json({ success: true, settings, shuttleUsers, roles });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeApi();
    if (auth.error) return auth.error;
    if (!isAdmin(auth.user)) {
      return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();

    // Action 1: Update SLA / Edit Window settings
    if (body.action === "SAVE_SETTINGS" && body.settings) {
      for (const [k, v] of Object.entries(body.settings)) {
        await prisma.shuttleSetting.upsert({
          where: { settingKey: k },
          create: { settingKey: k, settingValue: String(v) },
          update: { settingValue: String(v) },
        });
      }
      return NextResponse.json({ success: true, message: "Shuttle settings saved." });
    }

    // Action 2: Create a new Security Gate User
    if (body.action === "CREATE_USER") {
      const { name, email, password, shuttleLocationId } = body;
      if (!name || !email || !password) {
        return NextResponse.json({ success: false, message: "Name, email and password are required." }, { status: 400 });
      }
      const secRole = await prisma.role.findUnique({ where: { code: "SECURITY_GATE" } });
      if (!secRole) {
        return NextResponse.json({ success: false, message: "SECURITY_GATE role not configured." }, { status: 500 });
      }
      const hash = await bcrypt.hash(String(password), 10);
      const created = await prisma.user.create({
        data: {
          name: String(name).trim(),
          email: String(email).trim().toLowerCase(),
          password: hash,
          roleId: secRole.id,
          shuttleLocationId: shuttleLocationId ? Number(shuttleLocationId) : null,
          active: 1,
          permissions: {
            create: [
              { permissionKey: "access_shuttle_module" },
              { permissionKey: "shuttle_gate_capture" },
            ],
          },
        },
        select: {
          id: true,
          name: true,
          email: true,
          active: true,
          shuttleLocationId: true,
          shuttleLocation: { select: { id: true, code: true, name: true } },
          role: { select: { id: true, code: true, name: true } },
        },
      });
      return NextResponse.json({ success: true, user: created });
    }

    // Action 2B: Save Point-to-Point Transit SLA
    if (body.action === "SAVE_TRANSIT_SLA") {
      const fromId = Number(body.fromLocationId);
      const toId = Number(body.toLocationId);
      const mins = Number(body.expectedMins);
      if (!fromId || !toId || fromId === toId || !mins || mins <= 0) {
        return NextResponse.json({ success: false, message: "Valid distinct From/To points and positive minutes required." }, { status: 400 });
      }
      const sla = await prisma.shuttleTransitSla.upsert({
        where: { fromLocationId_toLocationId: { fromLocationId: fromId, toLocationId: toId } },
        create: { fromLocationId: fromId, toLocationId: toId, expectedMins: mins },
        update: { expectedMins: mins },
        include: {
          fromLocation: { select: { id: true, code: true, name: true } },
          toLocation: { select: { id: true, code: true, name: true } },
        },
      });
      return NextResponse.json({ success: true, sla });
    }

    // Action 3: Toggle user active
    if (body.action === "TOGGLE_USER" && body.userId) {
      const existing = await prisma.user.findUnique({
        where: { id: Number(body.userId) },
        include: { role: true },
      });
      if (!existing) {
        return NextResponse.json({ success: false, message: "User not found" }, { status: 404 });
      }
      if (!canManageRole(auth.user, existing.role?.code || "")) {
        return NextResponse.json(
          { success: false, message: "Forbidden: You cannot modify this user account." },
          { status: 403 }
        );
      }
      const updated = await prisma.user.update({
        where: { id: existing.id },
        data: { active: existing.active === 1 ? 0 : 1 },
      });
      return NextResponse.json({ success: true, active: updated.active });
    }

    return NextResponse.json({ success: false, message: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || "Failed" }, { status: 500 });
  }
}
