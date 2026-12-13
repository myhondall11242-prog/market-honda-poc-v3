"use client";

// Shared chart theme for recharts — aligned to extracted Tenjumps palette

export const CHART_COLORS = [
  "#814AC8", // primary dark purple
  "#12151B", // ink
  "#D9BBFF", // light purple
  "#E8C47A", // butter accent
  "#7FA0DC", // soft blue accent
  "#D2D1D2", // soft grey
  "#5B2F99", // deep purple
  "#2E7D5B", // success green
  "#B58AE6", // orchid
  "#5F6168", // muted ink
];

export const COLOR_SEQUENCE = (i: number) => CHART_COLORS[i % CHART_COLORS.length];

export const GOOD = "#2E7D5B";
export const BAD = "#B3261E";
export const NEUTRAL = "#5F6168";

export const AXIS = {
  stroke: "#5F6168",
  fontSize: 11,
  tickLine: false,
  axisLine: { stroke: "#D2D1D2" },
} as const;

export const GRID_STROKE = "#E6E6E8";

export const TOOLTIP_STYLE = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #D2D1D2",
  borderRadius: "10px",
  boxShadow: "none",
  fontSize: "12px",
  padding: "8px 12px",
  color: "#12151B",
} as const;
