import { describe, expect, it } from "vitest";
import { cn, formatCurrency, formatDate, formatNumber, riskColor } from "@/lib/utils";

describe("utils", () => {
  it("merges tailwind classes", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
    expect(cn("text-sm", false && "hidden", "font-bold")).toBe("text-sm font-bold");
  });

  it("formats numbers with the Indian locale", () => {
    expect(formatNumber(1234.567, 1)).toBe("1,234.6");
    expect(formatNumber(null)).toBe("—");
  });

  it("formats currency in lakh and crore", () => {
    expect(formatCurrency(50_000)).toBe("₹50,000");
    expect(formatCurrency(2_50_000)).toBe("₹2.50 L");
    expect(formatCurrency(3_50_00_000)).toBe("₹3.50 Cr");
  });

  it("formats dates safely", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate("not-a-date")).toBe("not-a-date");
    expect(formatDate("2026-01-15T00:00:00Z")).toContain("2026");
  });

  it("maps risk levels to colours", () => {
    expect(riskColor("critical")).toBe("#f43f5e");
    expect(riskColor("low")).toBe("#34d399");
    expect(riskColor(undefined)).toBe("#64748b");
  });
});
