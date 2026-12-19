import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { canManageRole } from "@/lib/permission-utils";

export interface UserUiPreferences {
  adminHiddenPages: string[];
  personalHiddenPages: string[];
  pinnedPages: string[];
  defaultLandingPage: string;
  tableDensity: "spacious" | "comfortable" | "compact";
}

export const DEFAULT_UI_PREFS: UserUiPreferences = {
  adminHiddenPages: [],
  personalHiddenPages: [],
  pinnedPages: [],
  defaultLandingPage: "/",
  tableDensity: "comfortable",
};

function parsePrefs(raw?: string | null): UserUiPreferences {
  if (!raw) return { ...DEFAULT_UI_PREFS };
  try {
    const parsed = JSON.parse(raw);
    return {
      adminHiddenPages: Array.isArray(parsed.adminHiddenPages) ? parsed.adminHiddenPages : [],
      personalHiddenPages: Array.isArray(parsed.personalHiddenPages) ? parsed.personalHiddenPages : [],
      pinnedPages: Array.isArray(parsed.pinnedPages) ? parsed.pinnedPages : [],
      defaultLandingPage: typeof parsed.defaultLandingPage === "string" && parsed.defaultLandingPage.startsWith("/")
        ? parsed.defaultLandingPage
        : "/",
      tableDensity:
        parsed.tableDensity === "compact"
          ? "compact"
          : parsed.tableDensity === "spacious"
          ? "spacious"
          : "comfortable",
    };
  } catch {
    return { ...DEFAULT_UI_PREFS };
  }
}

export async function GET(request: Request) {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const requestedUserId = searchParams.get("userId");
    let targetUserId = user.id;

    if (requestedUserId && Number(requestedUserId) !== user.id) {
      const isAdmin =
        user.roleCode === "SUPER_ADMIN" ||
        user.roleCode === "ADMIN" ||
        user.permissions.includes("manage_users");
      if (!isAdmin) {
        return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
      }
      targetUserId = Number(requestedUserId);
    }

    const setting = await prisma.systemSetting.findUnique({
      where: { settingKey: `user_ui_prefs_${targetUserId}` },
    });

    return NextResponse.json({
      success: true,
      preferences: parsePrefs(setting?.settingValue),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to load UI preferences" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const targetUserId = body.userId ? Number(body.userId) : user.id;
    const isSelf = targetUserId === user.id;
    const isAdmin =
      user.roleCode === "SUPER_ADMIN" ||
      user.roleCode === "ADMIN" ||
      user.permissions.includes("manage_users");

    if (!isSelf) {
      if (!isAdmin) {
        return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
      }
      const targetUser = await prisma.user.findUnique({
        where: { id: targetUserId },
        include: { role: true },
      });
      if (!targetUser) {
        return NextResponse.json({ success: false, message: "User not found" }, { status: 404 });
      }
      if (!canManageRole(user.roleCode, targetUser.role.code)) {
        return NextResponse.json(
          { success: false, message: "Insufficient authority to configure this user." },
          { status: 403 }
        );
      }
    }

    const key = `user_ui_prefs_${targetUserId}`;
    const existing = await prisma.systemSetting.findUnique({ where: { settingKey: key } });
    const current = parsePrefs(existing?.settingValue);

    const updated: UserUiPreferences = { ...current };

    // Admin-controlled fields
    if (isAdmin) {
      if (Array.isArray(body.adminHiddenPages)) {
        updated.adminHiddenPages = body.adminHiddenPages.map(String);
      }
      if (typeof body.defaultLandingPage === "string" && body.defaultLandingPage.startsWith("/")) {
        updated.defaultLandingPage = body.defaultLandingPage;
      }
    }

    // Self-controlled fields (or Admin editing self)
    if (isSelf) {
      if (Array.isArray(body.personalHiddenPages)) {
        updated.personalHiddenPages = body.personalHiddenPages.map(String);
      }
      if (Array.isArray(body.pinnedPages)) {
        updated.pinnedPages = body.pinnedPages.map(String);
      }
      if (
        body.tableDensity === "compact" ||
        body.tableDensity === "comfortable" ||
        body.tableDensity === "spacious"
      ) {
        updated.tableDensity = body.tableDensity;
      }
    }

    await prisma.systemSetting.upsert({
      where: { settingKey: key },
      update: {
        settingValue: JSON.stringify(updated),
        updatedBy: user.id,
        updatedAt: new Date(),
      },
      create: {
        settingKey: key,
        settingValue: JSON.stringify(updated),
        description: `UI Preferences & Sidebar Visibility for User #${targetUserId}`,
        updatedBy: user.id,
      },
    });

    return NextResponse.json({ success: true, preferences: updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to save UI preferences" },
      { status: 500 }
    );
  }
}
