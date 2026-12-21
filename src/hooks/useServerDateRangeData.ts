"use client";

import { useEffect, useRef, useState } from "react";

interface UseServerDateRangeOptions {
  scope: "dashboard" | "reports" | "analytics";
  initialTrips: any[];
  initialRequests: any[];
  startDate: string;
  endDate: string;
}

export function useServerDateRangeData({
  scope,
  initialTrips,
  initialRequests,
  startDate,
  endDate,
}: UseServerDateRangeOptions) {
  const [trips, setTrips] = useState<any[]>(initialTrips);
  const [requests, setRequests] = useState<any[]>(initialRequests);
  const [isLoadingRange, setIsLoadingRange] = useState(false);

  const initialKeyRef = useRef<string>(`${startDate}|${endDate}`);
  const cacheRef = useRef<Map<string, { trips: any[]; requests: any[] }>>(
    new Map([[`${startDate}|${endDate}`, { trips: initialTrips, requests: initialRequests }]])
  );

  useEffect(() => {
    if (!startDate || !endDate) return;
    const key = `${startDate}|${endDate}`;

    // Instant cache hit (including initial SSR month!)
    const cached = cacheRef.current.get(key);
    if (cached) {
      setTrips(cached.trips);
      setRequests(cached.requests);
      setIsLoadingRange(false);
      return;
    }

    const controller = new AbortController();
    setIsLoadingRange(true);

    fetch(
      `/api/reports/range?scope=${encodeURIComponent(scope)}&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
      { signal: controller.signal }
    )
      .then((res) => res.json())
      .then((json) => {
        if (json?.status === "success") {
          const nextTrips = Array.isArray(json.trips) ? json.trips : [];
          const nextRequests = Array.isArray(json.requests) ? json.requests : [];
          cacheRef.current.set(key, { trips: nextTrips, requests: nextRequests });
          setTrips(nextTrips);
          setRequests(nextRequests);
        }
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          console.error(`[useServerDateRangeData:${scope}] Fetch failed:`, err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingRange(false);
        }
      });

    return () => controller.abort();
  }, [scope, startDate, endDate]);

  return {
    trips,
    requests,
    isLoadingRange,
    initialKey: initialKeyRef.current,
  };
}
