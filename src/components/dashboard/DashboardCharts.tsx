"use client";

import React, { useEffect, useRef } from "react";
import {
  Chart,
  BarController,
  LineController,
  DoughnutController,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";

// Register Chart.js modules
Chart.register(
  BarController,
  LineController,
  DoughnutController,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler
);

interface TrendChartProps {
  labels: string[];
  tripsData: number[];
  kmData: number[];
}

export const TrendPerformanceChart: React.FC<TrendChartProps> = ({
  labels,
  tripsData,
  kmData,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstanceRef = useRef<Chart | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;

    chartInstanceRef.current = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Dispatched Trips",
            data: tripsData,
            backgroundColor: "rgba(37, 99, 235, 0.85)",
            borderColor: "#2563eb",
            borderWidth: 1,
            borderRadius: 6,
            yAxisID: "y",
            order: 2,
          },
          {
            label: "Distance Run (KM)",
            data: kmData,
            type: "line",
            borderColor: "#9333ea",
            backgroundColor: "rgba(147, 51, 234, 0.1)",
            borderWidth: 2,
            pointBackgroundColor: "#9333ea",
            pointRadius: 4,
            tension: 0.3,
            fill: true,
            yAxisID: "y1",
            order: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: "index",
          intersect: false,
        },
        plugins: {
          legend: {
            position: "top",
            labels: {
              boxWidth: 12,
              font: { size: 11, weight: "bold", family: "Inter" },
              color: "#334155",
            },
          },
          tooltip: {
            backgroundColor: "#1e293b",
            padding: 10,
            titleFont: { size: 12, weight: "bold", family: "Inter" },
            bodyFont: { size: 11, family: "Inter" },
          },
        },
        scales: {
          y: {
            type: "linear",
            display: true,
            position: "left",
            beginAtZero: true,
            ticks: {
              stepSize: 2,
              font: { size: 10, family: "Inter" },
              color: "#64748b",
            },
            grid: {
              color: "#f1f5f9",
            },
            title: {
              display: true,
              text: "Trips",
              font: { size: 10, weight: "bold", family: "Inter" },
              color: "#64748b",
            },
          },
          y1: {
            type: "linear",
            display: true,
            position: "right",
            beginAtZero: true,
            grid: {
              drawOnChartArea: false,
            },
            ticks: {
              font: { size: 10, family: "Inter" },
              color: "#64748b",
            },
            title: {
              display: true,
              text: "KM",
              font: { size: 10, weight: "bold", family: "Inter" },
              color: "#64748b",
            },
          },
          x: {
            grid: {
              display: false,
            },
            ticks: {
              font: { size: 10, weight: "bold", family: "Inter" },
              color: "#475569",
            },
          },
        },
      },
    });

    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
      }
    };
  }, [labels, tripsData, kmData]);

  return <canvas ref={canvasRef} />;
};

interface FleetUtilChartProps {
  highlyUtilised: number;
  underUtilised: number;
  unusedVehicles: number;
}

export const FleetUtilDoughnutChart: React.FC<FleetUtilChartProps> = ({
  highlyUtilised,
  underUtilised,
  unusedVehicles,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstanceRef = useRef<Chart | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;

    const total = highlyUtilised + underUtilised + unusedVehicles;
    const data = total > 0 ? [highlyUtilised, underUtilised, unusedVehicles] : [0, 0, 1];
    const bgColors = total > 0 ? ["#10b981", "#f59e0b", "#cbd5e1"] : ["#cbd5e1", "#cbd5e1", "#cbd5e1"];

    chartInstanceRef.current = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: [
          "Highly Utilised (>3 trips)",
          "Under Utilised (1-3 trips)",
          "Idle (0 trips)",
        ],
        datasets: [
          {
            data,
            backgroundColor: bgColors,
            hoverOffset: 4,
            borderWidth: 2,
            borderColor: "#ffffff",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false,
          },
          tooltip: {
            backgroundColor: "#1e293b",
            padding: 8,
            bodyFont: { size: 11, family: "Inter" },
            callbacks: {
              label: (ctxItem) => {
                if (total <= 0) return " No active fleet in filter";
                return ` ${ctxItem.label}: ${ctxItem.raw}`;
              },
            },
          },
        },
        cutout: "70%",
      },
    });

    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
      }
    };
  }, [highlyUtilised, underUtilised, unusedVehicles]);

  return <canvas ref={canvasRef} />;
};

interface CostBreakdownProps {
  kmBasedCost: number;
  fixedFleetCost: number;
  adhocCost: number;
}

export const CostBreakdownDoughnutChart: React.FC<CostBreakdownProps> = ({
  kmBasedCost,
  fixedFleetCost,
  adhocCost,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstanceRef = useRef<Chart | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    if (chartInstanceRef.current) chartInstanceRef.current.destroy();
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;

    const total = kmBasedCost + fixedFleetCost + adhocCost;
    const data = total > 0 ? [kmBasedCost, fixedFleetCost, adhocCost] : [1, 0, 0];
    const colors = total > 0 ? ["#4f46e5", "#0ea5e9", "#f59e0b"] : ["#e2e8f0", "#e2e8f0", "#e2e8f0"];

    chartInstanceRef.current = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: ["KM-Based Commercial", "Fixed Contract Lease", "Ad-Hoc / Outside Hires"],
        datasets: [
          {
            data,
            backgroundColor: colors,
            borderWidth: 2,
            borderColor: "#ffffff",
            hoverOffset: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "66%",
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              boxWidth: 10,
              padding: 12,
              font: { size: 11, weight: "bold", family: "Inter" },
              color: "#334155",
            },
          },
          tooltip: {
            backgroundColor: "#0f172a",
            padding: 10,
            callbacks: {
              label: (ctxItem) => {
                if (total <= 0) return " No spend data";
                const val = Number(ctxItem.raw || 0);
                const pct = ((val / total) * 100).toFixed(1);
                return ` Rs. ${val.toLocaleString(undefined, { maximumFractionDigits: 0 })} (${pct}%)`;
              },
            },
          },
        },
      },
    });

    return () => {
      if (chartInstanceRef.current) chartInstanceRef.current.destroy();
    };
  }, [kmBasedCost, fixedFleetCost, adhocCost]);

  return <canvas ref={canvasRef} />;
};

interface PlantComparisonProps {
  labels: string[];
  spendData: number[];
  cbmData: number[];
}

export const PlantComparisonBarChart: React.FC<PlantComparisonProps> = ({
  labels,
  spendData,
  cbmData,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstanceRef = useRef<Chart | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    if (chartInstanceRef.current) chartInstanceRef.current.destroy();
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;

    chartInstanceRef.current = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Allocated Spend (Rs.)",
            data: spendData,
            backgroundColor: "rgba(79, 70, 229, 0.85)",
            borderColor: "#4f46e5",
            borderWidth: 1,
            borderRadius: 6,
            yAxisID: "y",
          },
          {
            label: "Cargo Volume (CBM)",
            data: cbmData,
            type: "line",
            borderColor: "#10b981",
            backgroundColor: "rgba(16, 185, 129, 0.12)",
            borderWidth: 2,
            pointBackgroundColor: "#10b981",
            pointRadius: 4,
            tension: 0.25,
            fill: false,
            yAxisID: "y1",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            position: "top",
            labels: {
              boxWidth: 12,
              font: { size: 11, weight: "bold", family: "Inter" },
              color: "#334155",
            },
          },
          tooltip: {
            backgroundColor: "#0f172a",
            padding: 10,
          },
        },
        scales: {
          y: {
            type: "linear",
            position: "left",
            beginAtZero: true,
            grid: { color: "#f1f5f9" },
            ticks: { font: { size: 10, family: "Inter" }, color: "#64748b" },
            title: { display: true, text: "Spend (Rs.)", font: { size: 10, weight: "bold" }, color: "#64748b" },
          },
          y1: {
            type: "linear",
            position: "right",
            beginAtZero: true,
            grid: { drawOnChartArea: false },
            ticks: { font: { size: 10, family: "Inter" }, color: "#059669" },
            title: { display: true, text: "CBM", font: { size: 10, weight: "bold" }, color: "#059669" },
          },
          x: {
            grid: { display: false },
            ticks: { font: { size: 10, weight: "bold", family: "Inter" }, color: "#475569" },
          },
        },
      },
    });

    return () => {
      if (chartInstanceRef.current) chartInstanceRef.current.destroy();
    };
  }, [labels, spendData, cbmData]);

  return <canvas ref={canvasRef} />;
};
