export interface RouteStopForKm {
  locationId: number;
  stopSequence: number;
  cumulativeDistanceKm: number | string | null;
}

export interface RouteForKm {
  id: number;
  originLocationId: number;
  totalDistanceKm?: number | string | null;
  stops?: RouteStopForKm[];
}

export interface DirectRouteKmMaps {
  directMap: Record<string, number>;
  stopMap: Record<string, number>;
}

/**
 * Builds lookup maps from active routes & stops for Origin -> Destination KM:
 * - Priority 1 (directMap): 1-stop direct routes (originLocationId -> locationId)
 * - Priority 2 (stopMap): Multi-stop route cumulativeDistanceKm (originLocationId -> locationId)
 */
export function buildDirectRouteKmMaps(routes: RouteForKm[]): DirectRouteKmMaps {
  const directMap: Record<string, number> = {};
  const stopMap: Record<string, number> = {};

  for (const r of routes || []) {
    const originId = Number(r.originLocationId);
    if (!originId) continue;

    const deliveryStops = (r.stops || []).filter((s) => Number(s.stopSequence) > 0);

    // Priority 1: Direct 1-stop route
    if (deliveryStops.length === 1) {
      const stop = deliveryStops[0];
      const km = Number(stop.cumulativeDistanceKm || r.totalDistanceKm || 0);
      if (km > 0) {
        const key = `${originId}:${stop.locationId}`;
        if (!directMap[key]) {
          directMap[key] = km;
        }
      }
    }

    // Priority 2: Any route stop cumulativeDistanceKm
    for (const s of deliveryStops) {
      const km = Number(s.cumulativeDistanceKm || 0);
      if (km > 0) {
        const key = `${originId}:${s.locationId}`;
        if (!stopMap[key]) {
          stopMap[key] = km;
        }
      }
    }
  }

  return { directMap, stopMap };
}

/**
 * Resolves the exact standalone KM for a single request using ONLY Route / RouteStop data.
 * Never reads vehicle_requests.planned_distance_km or hardcoded fallbacks.
 */
export function resolveRequestStandaloneKm(
  fromLocationId: number | null | undefined,
  toLocationId: number | null | undefined,
  maps: DirectRouteKmMaps,
  tripRoute?: RouteForKm | null
): { km: number | null; source: "DIRECT_ROUTE" | "COMBINED_STOP" | "MISSING" } {
  const fromId = Number(fromLocationId || 0);
  const toId = Number(toLocationId || 0);
  if (!fromId || !toId) {
    return { km: null, source: "MISSING" };
  }

  const key = `${fromId}:${toId}`;
  if (maps.directMap[key] > 0) {
    return { km: maps.directMap[key], source: "DIRECT_ROUTE" };
  }

  if (tripRoute && Number(tripRoute.originLocationId) === fromId) {
    const matchingStop = (tripRoute.stops || []).find(
      (s) => Number(s.locationId) === toId && Number(s.cumulativeDistanceKm || 0) > 0
    );
    if (matchingStop) {
      return { km: Number(matchingStop.cumulativeDistanceKm), source: "COMBINED_STOP" };
    }
  }

  if (maps.stopMap[key] > 0) {
    return { km: maps.stopMap[key], source: "COMBINED_STOP" };
  }

  return { km: null, source: "MISSING" };
}
