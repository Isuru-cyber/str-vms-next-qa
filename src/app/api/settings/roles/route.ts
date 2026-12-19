import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { getRoleDefaultPermissions, ALL_SYSTEM_PERMISSIONS } from "@/lib/permission-utils";
import { ActivityLogger } from "@/lib/logger";

const ROLE_DEFAULTS_KEY = "role_default_permissions";

async function loadRoleOverrides(): Promise<Record<string, string[]>> {
  try {
    const setting = await prisma.systemSetting.findUnique({
      where: { settingKey: ROLE_DEFAULTS_KEY },
    });
    if (!setting?.settingValue) return {};
    const parsed = JSON.parse(setting.settingValue);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export async function GET() {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const roles = await prisma.role.findMany({
      include: { _count: { select: { users: true } } },
      orderBy: { id: "asc" },
    });
    const overrides = await loadRoleOverrides();

    const data = roles.map((r) => {
      const code = r.code.toUpperCase();
      const permissions =
        code === "SUPER_ADMIN"
          ? ALL_SYSTEM_PERMISSIONS.map((p) => p.key)
          : Array.isArray(overrides[code])
          ? overrides[code]
          : getRoleDefaultPermissions(code);
      return {
        id: r.id,
        code: r.code,
        name: r.name,
        userCount: r._count.users,
        permissions,
        isCustomOverride: Array.isArray(overrides[code]),
      };
    });

    return NextResponse.json({ success: true, roles: data });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to load roles" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSession();
    if (!user || user.roleCode !== "SUPER_ADMIN") {
      return NextResponse.json(
        { success: false, message: "Only Super Admin can create custom roles." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const rawCode = String(body.code || "").trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_");
    const name = String(body.name || "").trim();
    const permissions: string[] = Array.isArray(body.permissions) ? body.permissions.map(String) : [];

    if (!rawCode || rawCode.length < 2 || !name) {
      return NextResponse.json(
        { success: false, message: "Role code and display name are required." },
        { status: 400 }
      );
    }

    const existing = await prisma.role.findFirst({ where: { code: rawCode } });
    if (existing) {
      return NextResponse.json(
        { success: false, message: `Role code "${rawCode}" already exists.` },
        { status: 409 }
      );
    }

    const created = await prisma.role.create({
      data: { code: rawCode, name },
    });

    if (permissions.length > 0) {
      const overrides = await loadRoleOverrides();
      overrides[rawCode] = permissions;
      await prisma.systemSetting.upsert({
        where: { settingKey: ROLE_DEFAULTS_KEY },
        update: { settingValue: JSON.stringify(overrides), updatedBy: user.id, updatedAt: new Date() },
        create: {
          settingKey: ROLE_DEFAULTS_KEY,
          settingValue: JSON.stringify(overrides),
          description: "Custom default permission templates per role",
          updatedBy: user.id,
        },
      });
    }

    await ActivityLogger.log(
      "SETTINGS",
      "CREATE_ROLE",
      created.id,
      `Created custom role ${name} (${rawCode}) with ${permissions.length} default permissions`,
      user.id
    );

    return NextResponse.json({ success: true, role: created });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to create role" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getSession();
    if (!user || user.roleCode !== "SUPER_ADMIN") {
      return NextResponse.json(
        { success: false, message: "Only Super Admin can update role default templates." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const code = String(body.code || "").trim().toUpperCase();
    const permissions: string[] = Array.isArray(body.permissions) ? body.permissions.map(String) : [];

    if (!code || code === "SUPER_ADMIN") {
      return NextResponse.json(
        { success: false, message: "Invalid or immutable role code." },
        { status: 400 }
      );
    }

    const overrides = await loadRoleOverrides();
    overrides[code] = permissions;

    await prisma.systemSetting.upsert({
      where: { settingKey: ROLE_DEFAULTS_KEY },
      update: { settingValue: JSON.stringify(overrides), updatedBy: user.id, updatedAt: new Date() },
      create: {
        settingKey: ROLE_DEFAULTS_KEY,
        settingValue: JSON.stringify(overrides),
        description: "Custom default permission templates per role",
        updatedBy: user.id,
      },
    });

    await ActivityLogger.log(
      "SETTINGS",
      "UPDATE_ROLE_TEMPLATE",
      code,
      `Updated default permission template for role ${code} (${permissions.length} permissions)`,
      user.id
    );

    return NextResponse.json({ success: true, code, permissions });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to update role template" },
      { status: 500 }
    );
  }
}
