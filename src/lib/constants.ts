/**
 * Standard Trip Statuses across STR-VMS
 */

// Active trips where vehicle and driver are considered occupied
export const ACTIVE_TRIP_STATUSES = [
  "ASSIGNED",
  "DISPATCHED",
  "IN_TRANSIT",
] as const;

export type ActiveTripStatus = (typeof ACTIVE_TRIP_STATUSES)[number];

// Terminal / Finished trips where vehicle and driver are considered released
export const TERMINAL_TRIP_STATUSES = [
  "COMPLETED",
  "RECONCILED",
  "FINALIZED",
  "CLOSED",
  "CANCELLED",
] as const;

export type TerminalTripStatus = (typeof TERMINAL_TRIP_STATUSES)[number];

// Trips locked against structural modifications (adding/removing requests, reversing)
export const LOCKED_TRIP_STATUSES = [
  "COMPLETED",
  "RECONCILED",
  "FINALIZED",
  "CLOSED",
] as const;

export interface TripLockConfig {
  reopenDayLimit: number;
  lockedMonths: string[];
  previousMonth: string;
  isPreviousMonthLocked: boolean;
}

export function getTripReopenBlockReason(
  trip: { status?: string; completedAt?: string | Date | null; updatedAt?: string | Date | null; createdAt?: string | Date | null },
  config?: TripLockConfig | null
): string | null {
  if (!trip || trip.status !== "COMPLETED") {
    return "Only COMPLETED trips can be reopened.";
  }
  const refDateRaw = trip.completedAt || trip.updatedAt || trip.createdAt;
  if (!refDateRaw) return null;
  const refDate = new Date(refDateRaw);
  if (isNaN(refDate.getTime())) return null;

  const dayLimit = config?.reopenDayLimit ?? 3;
  const lockedMonths = config?.lockedMonths ?? [];

  const tripMonth = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, "0")}`;
  if (lockedMonths.includes(tripMonth)) {
    return `Month ${tripMonth} is locked (Month-End Protection).`;
  }

  if (dayLimit > 0) {
    const elapsedMs = Date.now() - refDate.getTime();
    if (elapsedMs > dayLimit * 24 * 60 * 60 * 1000) {
      return `Reopen window expired (${dayLimit} day limit after completion).`;
    }
  }

  return null;
}
