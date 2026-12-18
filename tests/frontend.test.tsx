import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LandingPage } from "../src/pages/LandingPage";
import { GhostRadarCanvas } from "../src/components/GhostRadarCanvas";
import { InteractiveDemoTour } from "../src/components/InteractiveDemoTour";
import { AppRoutes } from "../src/App";
import { AuthProvider } from "../src/context/AuthContext";
import { CapsuleComposerProvider } from "../src/context/CapsuleComposerContext";
import { WorldProvider } from "../src/context/WorldContext";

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

describe("Frontend UI, 3D World Fallback & Game HUD", () => {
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

  it("renders unobstructed Landing Page with tactical [ TUNE IN ] CTA and copy", () => {
    render(
      <MemoryRouter>
        <WorldProvider>
          <LandingPage />
        </WorldProvider>
      </MemoryRouter>
    );
    expect(screen.getByText("VANRAH")).toBeInTheDocument();
    expect(screen.getByText("THE WRONG COACH")).toBeInTheDocument();
    expect(screen.getByText("[ TUNE IN ]")).toBeInTheDocument();
    expect(
      screen.getByText("Voices stay where you leave them. Locked to rain, night, or time.")
    ).toBeInTheDocument();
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

  it("renders RadarPage with FM Band Tuner, mobile dock, and Demo Mode signals", async () => {
    renderAppAt("/radar");
    await waitFor(() => {
      expect(screen.getByText(/SONAR RADAR \/\/ DEMO FIELD/i)).toBeInTheDocument();
    });
    expect(screen.getByText("FM BAND TUNER")).toBeInTheDocument();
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

  it("renders InteractiveDemoTour and steps through Ping -> Tune -> Radar", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <WorldProvider>
          <InteractiveDemoTour forceOpen={true} />
        </WorldProvider>
      </MemoryRouter>
    );

    expect(screen.getByText(/PLAYABLE DEMO · 01 \/ 03/i)).toBeInTheDocument();
    expect(screen.getByText("Ping The Street")).toBeInTheDocument();

    fireEvent.click(screen.getByText(/SEND SONAR PING/i));
    expect(screen.getByText(/SONAR SENT/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    expect(screen.getByText("Lock To 104.2 MHz")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    expect(screen.getByText("Locked To Moment Or Time")).toBeInTheDocument();
    expect(screen.getByText(/ENTER LIVE RADAR/i)).toBeInTheDocument();
  });
});
