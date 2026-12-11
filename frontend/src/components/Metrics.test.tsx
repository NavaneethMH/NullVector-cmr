import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ConfidenceBar, MetricCard, ScoreRing } from "@/components/Metrics";
import { RiskBadge } from "@/components/ui/badge";

describe("shared components", () => {
  it("renders a metric card with label and value", () => {
    render(<MetricCard label="Monitored sites" value={28} sub="demo" />);
    expect(screen.getByText("Monitored sites")).toBeInTheDocument();
    expect(screen.getByText("28")).toBeInTheDocument();
  });

  it("shows confidence as a percentage", () => {
    render(<ConfidenceBar value={0.784} />);
    expect(screen.getByText("78%")).toBeInTheDocument();
  });

  it("handles missing confidence", () => {
    render(<ConfidenceBar value={null} />);
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("renders a rounded score ring", () => {
    render(<ScoreRing score={71.6} />);
    expect(screen.getByText("72")).toBeInTheDocument();
  });

  it("renders the risk badge label", () => {
    render(<RiskBadge level="critical" />);
    expect(screen.getByText("critical")).toBeInTheDocument();
  });
});
