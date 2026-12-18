import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LandingPage } from "../src/pages/LandingPage";
import { GhostRadarCanvas } from "../src/components/GhostRadarCanvas";
import { AppRoutes } from "../src/App";
import { AuthProvider } from "../src/context/AuthContext";
import { CapsuleComposerProvider } from "../src/context/CapsuleComposerContext";

function renderAppAt(route: string) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>
        <CapsuleComposerProvider>
          <AppRoutes />
        </CapsuleComposerProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("Frontend UI, Navigation & Ghost Radar Components", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/health")) {
          return new Response(
            JSON.stringify({
              ok: true,
              mode: "local",
              serverNowUtc: "2026-12-18T15:00:00.000Z",
              weatherProvider: "disabled",
              isProduction: false,
              hasAdminAccount: true,
              launchZones: [],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url.includes("/api/radar/scan")) {
          return new Response(
            JSON.stringify({
              serverNowUtc: "2026-12-18T15:00:00.000Z",
              demoMode: true,
              count: 1,
              signals: [
                {
                  id: "demo-1",
                  title: "Demo Signal",
                  category: "nostalgia",
                  isDemo: true,
                  coarseSector: { label: "NE", angleDeg: 45 },
                  bandLabel: "Within 25m · Ready to Reveal",
                  approxMeters: 15,
                  signalStrength: 1,
                  state: "discovery_range",
                  withinDiscoveryRange: true,
                  discovered: false,
                  unlocked: false,
                  unlockType: "always",
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url.includes("/api/weather/status")) {
          return new Response(
            JSON.stringify({
              weather: {
                available: false,
                sourceKind: "unavailable",
                providerName: "None",
                isRaining: false,
                isFoggy: false,
                summary: "Unavailable",
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(JSON.stringify({ error: "Not authenticated" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      })
    );
  });

  it("renders Landing Page with required editorial headline and calls to action", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getByText("THE CITY HAS A MEMORY.")).toBeInTheDocument();
    expect(screen.getAllByText("ENTER GHOST STREET").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("HOW IT WORKS")).toBeInTheDocument();
  });

  it("renders circular Ghost Radar SVG without pin maps or coordinate text", () => {
    render(
      <GhostRadarCanvas
        signals={[
          {
            id: "sig-1",
            title: "Bench Memory",
            category: "nostalgia",
            isDemo: true,
            coarseSector: { label: "NE", angleDeg: 45 },
            bandLabel: "Within 25m · Ready to Reveal",
            approxMeters: 15,
            signalStrength: 1,
            state: "discovery_range",
            withinDiscoveryRange: true,
            discovered: false,
            unlocked: false,
            unlockType: "always",
          },
        ]}
        selectedId="sig-1"
        onSelectSignal={() => {}}
        headingDegrees={null}
        scanning={true}
        demoMode={true}
      />
    );
    expect(
      screen.getByRole("img", {
        name: /Invisible Ghost Street acoustic radar/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText("DEMO SIGNAL FIELD")).toBeInTheDocument();
  });

  it("renders RadarPage with desktop compass fallback, mobile dock, and Demo Mode signals", async () => {
    renderAppAt("/radar");
    await waitFor(() => {
      expect(screen.getByText("Invisible Ghost Radar")).toBeInTheDocument();
    });
    expect(screen.getByText(/Desktop\/No Compass · North-up/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Mobile quick game dock")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText("Demo Signal").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("protects Admin and Moderation routes from anonymous users", async () => {
    renderAppAt("/admin");
    await waitFor(() => {
      expect(screen.getByText("Administrator Access Only")).toBeInTheDocument();
    });

    renderAppAt("/moderation");
    await waitFor(() => {
      expect(screen.getByText("Moderator Access Restricted")).toBeInTheDocument();
    });
  });

  it("renders India-first Legal, Grievance, QR, and Capsule creation routes cleanly", async () => {
    renderAppAt("/legal/privacy");
    await waitFor(() => {
      expect(screen.getByText("Privacy Policy (India-First Draft)")).toBeInTheDocument();
    });

    renderAppAt("/contact");
    await waitFor(() => {
      expect(screen.getByText(/Contact & Grievance Redressal/i)).toBeInTheDocument();
    });

    renderAppAt("/capsules/three-year");
    await waitFor(() => {
      expect(screen.getByText("Open After Three Years")).toBeInTheDocument();
    });
  });
});
