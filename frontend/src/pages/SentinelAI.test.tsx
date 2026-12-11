import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import SentinelAIPage from "@/pages/SentinelAI";
import { ToastProvider } from "@/components/ui/toast";
import { api } from "@/services/api";

vi.mock("@/services/api", () => ({
  api: {
    aiQuery: vi.fn(),
  },
}));

const mockedQuery = vi.mocked(api.aiQuery);

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <SentinelAIPage />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe("Sentinel AI interaction", () => {
  beforeEach(() => {
    mockedQuery.mockReset();
  });

  it("sends a question and renders the grounded answer", async () => {
    mockedQuery.mockResolvedValue({
      answer: "Highest-priority locations by latest risk score:\n- Kolar Gold Fields (MineRegen): critical - 71.5/100",
      intent: "top_risk",
      module: null,
      tool_calls: [{ tool: "top_risk_sites", args: {} }],
      evidence: [{ label: "Sites considered", value: "28" }],
      recommendations: ["Start with Kolar Gold Fields."],
      sites: [{ site_id: 54, site_name: "Kolar Gold Fields", module: "mine" }],
      limitations: ["Answers are derived only from records stored in TerraSentinel."],
      llm_used: false,
      fallback_engine: "local_structured_query",
    });

    const user = userEvent.setup();
    renderPage();

    const input = screen.getByPlaceholderText(/Ask Sentinel AI/i);
    await user.type(input, "Which location needs attention first?");
    await user.click(screen.getByRole("button", { name: /send/i }));

    await waitFor(() => expect(mockedQuery).toHaveBeenCalledWith("Which location needs attention first?", undefined));
    expect((await screen.findAllByText(/Kolar Gold Fields/)).length).toBeGreaterThan(0);
    expect(screen.getByText(/top_risk_sites/)).toBeInTheDocument();
    expect(screen.getByText(/Start with Kolar Gold Fields/)).toBeInTheDocument();
    expect(screen.getByText(/local_structured_query/)).toBeInTheDocument();
  });

  it("runs a suggested query chip", async () => {
    mockedQuery.mockResolvedValue({
      answer: "Environmental intelligence summary:\n- MethaneMap: 10 sites assessed",
      intent: "module_summary",
      module: null,
      tool_calls: [],
      evidence: [],
      recommendations: [],
      sites: [],
      limitations: [],
      llm_used: false,
      fallback_engine: "local_structured_query",
    });
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByText("Which monitored location needs attention first?"));
    await waitFor(() => expect(mockedQuery).toHaveBeenCalled());
    expect(await screen.findByText(/MethaneMap: 10 sites/)).toBeInTheDocument();
  });

  it("shows a graceful error message when the API fails", async () => {
    mockedQuery.mockRejectedValue(new Error("Network down"));
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByPlaceholderText(/Ask Sentinel AI/i), "summary please");
    await user.click(screen.getByRole("button", { name: /send/i }));
    expect(await screen.findByText(/could not complete that query/i)).toBeInTheDocument();
  });
});
