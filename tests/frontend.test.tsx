import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LandingPage } from "../src/pages/LandingPage";
import { GhostRadarCanvas } from "../src/components/GhostRadarCanvas";
import { SpotlightTour } from "../src/components/SpotlightTour";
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

describe("Sooril UI, Interactive 3D World Fallback, Coach-Mark Tour & Flows", () => {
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
              serverNowUtc: "2026-12-19T06:00:00.000Z",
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
              serverNowUtc: "2026-12-19T06:00:00.000Z",
              demoMode: true,
              count: 1,
              signals: [
                {
                  id: "demo-1",
                  title: "Demo Signal",
                  category: "nostalgia",
                  isDemo: true,
                  coarseSector: { label: "NE", angleDeg: 45 },
                  bandLabel: "Within 25m · Ready to Play",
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
                available: true,
                sourceKind: "observation",
                providerName: "NOAA",
                condition: "clear",
                temperatureC: 25,
                isRaining: false,
                isFoggy: false,
                summary: "Clear Sky · 25°C",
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

  it("renders warm daylight Sooril Landing Page with Start Exploring & Drop a Voice CTAs", () => {
    render(
      <MemoryRouter>
        <WorldProvider>
          <LandingPage />
        </WorldProvider>
      </MemoryRouter>
    );
    expect(screen.getByText(/Leave a voice\./i)).toBeInTheDocument();
    expect(screen.getByText(/Let the place keep it\./i)).toBeInTheDocument();
    expect(screen.getByText("Start Exploring")).toBeInTheDocument();
    expect(screen.getByText("Drop a Voice")).toBeInTheDocument();
  });

  it("renders circular Sooril radar SVG without pin maps or exact coordinate text", () => {
    render(
      <GhostRadarCanvas
        signals={[
          {
            id: "sig-1",
            title: "Bench Memory",
            category: "nostalgia",
            isDemo: true,
            coarseSector: { label: "NE", angleDeg: 45 },
            bandLabel: "Within 25m · Ready to Play",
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
    expect(screen.getByRole("img", { name: /Sooril acoustic radar/i })).toBeInTheDocument();
    expect(screen.getByText("DEMO SIGNAL FIELD")).toBeInTheDocument();
  });

  it("renders Explore RadarPage with FM Band Tuner, bottom dock, and Demo Walk", async () => {
    renderAppAt("/radar");
    await waitFor(() => {
      expect(screen.getByText(/Explore Voices \(Demo\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText("FM BAND TUNER")).toBeInTheDocument();
    expect(screen.getByLabelText("Mobile quick game dock")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText("Demo Signal").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("renders Create Capsule studio with Wait Timer (Y/M/D/H/Min), Custom Daily Hours & Live Weather Seal", async () => {
    renderAppAt("/create");
    await waitFor(() => {
      expect(screen.getByText("Drop a Voice")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Wait timer / date"));
    expect(screen.getByText("5 min")).toBeInTheDocument();
    expect(screen.getByText("2 yrs")).toBeInTheDocument();
    expect(screen.getByText("Minutes")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Daily custom hours"));
    expect(screen.getByText("Opens at")).toBeInTheDocument();
    expect(screen.getByText("Closes at")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Live weather seal"));
    expect(screen.getByText(/Stamped with Live Sky/i)).toBeInTheDocument();
  });

  it("steps through the YouTube-style SpotlightTour coach marks", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <WorldProvider>
          <SpotlightTour forceOpen={true} />
        </WorldProvider>
      </MemoryRouter>
    );

    expect(screen.getByText("Spin & tap the sound monument")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    expect(screen.getByText("Automatic regional weather")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    expect(screen.getByText("Explore voices around you")).toBeInTheDocument();
  });

  it("protects Admin/Moderation routes and renders legal & capsule routes cleanly", async () => {
    renderAppAt("/admin");
    await waitFor(() => {
      expect(screen.getByText("Administrator Access Only")).toBeInTheDocument();
    });

    renderAppAt("/moderation");
    await waitFor(() => {
      expect(screen.getByText("Moderator Access Restricted")).toBeInTheDocument();
    });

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
