import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LandingPage } from "../src/pages/LandingPage";
import { GhostRadarCanvas } from "../src/components/GhostRadarCanvas";
import { VemStoryGuide } from "../src/components/VemStoryGuide";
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

describe("Vanrah UI, Liquid 3D Vem Sphere, Story Guide & Flows", () => {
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
                temperatureC: 27,
                isRaining: false,
                isFoggy: false,
                summary: "Clear Sky · 27°C",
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

  it("renders minimal white-and-mint Vanrah Landing Page with Find vems & Drop a vem CTAs", () => {
    render(
      <MemoryRouter>
        <WorldProvider>
          <LandingPage />
        </WorldProvider>
      </MemoryRouter>
    );
    expect(screen.getByText(/hide a/i)).toBeInTheDocument();
    expect(screen.getByText("Find vems")).toBeInTheDocument();
    expect(screen.getByText("Drop a vem")).toBeInTheDocument();
  });

  it("renders circular Vanrah vem scanner SVG without pin maps or exact coordinate text", () => {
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
    expect(screen.getByRole("img", { name: /Vanrah vem scanner/i })).toBeInTheDocument();
    expect(screen.getByText("YOU")).toBeInTheDocument();
    expect(screen.getByText("Demo Mode")).toBeInTheDocument();
  });

  it("renders simplified Find Vems (Demo) RadarPage with Demo Walk, nearby list & bottom dock", async () => {
    renderAppAt("/radar");
    await waitFor(() => {
      expect(screen.getByText(/Find Vems \(Demo\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText("Demo Walk")).toBeInTheDocument();
    expect(screen.getByText(/reaching/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Mobile quick game dock")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText("Demo Signal").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("renders Create Vem studio with Wait Timer (Y/M/D/H/Min), Custom Daily Hours & Live Weather Seal", async () => {
    renderAppAt("/create");
    await waitFor(() => {
      expect(screen.getByText("Drop a Vem")).toBeInTheDocument();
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

    expect(screen.getByText("How many people can listen?")).toBeInTheDocument();
    expect(screen.getByText("How long should this stay active?")).toBeInTheDocument();
    expect(screen.getByText(/Auto-delete audio & data from server/i)).toBeInTheDocument();
  });

  it("steps through the interactive 3-step Demo Session (Create, Upload & Auto-Delete, Hear Sample)", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <WorldProvider>
          <VemStoryGuide forceOpen={true} />
        </WorldProvider>
      </MemoryRouter>
    );

    expect(screen.getByText("A vem is a voice hidden at a real spot.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    expect(screen.getByText("Three taps. Total control.")).toBeInTheDocument();
    expect(screen.getByText("Auto-Deletes")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    expect(screen.getByText("Ready to hunt your first vem?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Hear Sample/i })).toBeInTheDocument();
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

  it("loads real-time regional weather for the visitor's edge city when /region-weather.json returns coordinates", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/region-weather.json")) {
          return new Response(
            JSON.stringify({
              available: true,
              latitude: 25.3176,
              longitude: 82.9739,
              city: "Varanasi",
              region: "Uttar Pradesh",
              country: "IN",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url.includes("/api/weather/status") && url.includes("25.3176")) {
          return new Response(
            JSON.stringify({
              weather: {
                available: true,
                sourceKind: "forecast",
                providerName: "MET Norway",
                condition: "clouds",
                temperatureC: 15,
                isRaining: false,
                isFoggy: false,
                summary: "Cloudy forecast · 15°C",
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url.includes("/api/health")) {
          return new Response(
            JSON.stringify({
              ok: true,
              mode: "local",
              serverNowUtc: "2026-12-19T14:00:00.000Z",
              weatherProvider: "aviationweather",
              isProduction: false,
              hasAdminAccount: true,
              launchZones: [],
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

    renderAppAt("/");
    await waitFor(() => {
      expect(screen.getByText("15°C")).toBeInTheDocument();
      expect(screen.getAllByText(/Varanasi/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  it("renders interactive GPS & Microphone permission setup controls on OnboardingPage", async () => {
    renderAppAt("/onboarding");
    await waitFor(() => {
      expect(screen.getByText(/Enable Location & Mic for Vanrah/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Allow Location/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Allow Microphone/i })).toBeInTheDocument();
  });
});
