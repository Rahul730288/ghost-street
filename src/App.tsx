import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "@/context/AuthContext";
import { CapsuleComposerProvider } from "@/context/CapsuleComposerContext";
import { WorldProvider } from "@/context/WorldContext";
import { Layout } from "@/components/Layout";

// Lazy-load page bundles for fast mobile performance
const LandingPage = lazy(() => import("@/pages/LandingPage").then((m) => ({ default: m.LandingPage })));
const AboutPage = lazy(() => import("@/pages/AboutAndOnboardingPages").then((m) => ({ default: m.AboutPage })));
const OnboardingPage = lazy(() => import("@/pages/AboutAndOnboardingPages").then((m) => ({ default: m.OnboardingPage })));
const LoginPage = lazy(() => import("@/pages/AuthPages").then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import("@/pages/AuthPages").then((m) => ({ default: m.RegisterPage })));
const RadarPage = lazy(() => import("@/pages/RadarPage").then((m) => ({ default: m.RadarPage })));
const NearbyEchoesPage = lazy(() => import("@/pages/NearbyEchoesPage").then((m) => ({ default: m.NearbyEchoesPage })));
const CapsuleDiscoveryPage = lazy(() => import("@/pages/CapsuleDiscoveryAndPlayerPages").then((m) => ({ default: m.CapsuleDiscoveryPage })));
const AudioPlayerPage = lazy(() => import("@/pages/CapsuleDiscoveryAndPlayerPages").then((m) => ({ default: m.AudioPlayerPage })));
const CapsuleCountdownPage = lazy(() => import("@/pages/CapsuleDiscoveryAndPlayerPages").then((m) => ({ default: m.CapsuleCountdownPage })));
const TimeCapsulesOverviewPage = lazy(() => import("@/pages/CapsuleDiscoveryAndPlayerPages").then((m) => ({ default: m.TimeCapsulesOverviewPage })));
const CreateCapsulePage = lazy(() => import("@/pages/CreateCapsulePages").then((m) => ({ default: m.CreateCapsulePage })));
const RecordAudioPage = lazy(() => import("@/pages/CreateCapsulePages").then((m) => ({ default: m.RecordAudioPage })));
const UploadAudioPage = lazy(() => import("@/pages/CreateCapsulePages").then((m) => ({ default: m.UploadAudioPage })));
const SelectLocationPage = lazy(() => import("@/pages/CreateCapsulePages").then((m) => ({ default: m.SelectLocationPage })));
const SelectUnlockPage = lazy(() => import("@/pages/CreateCapsulePages").then((m) => ({ default: m.SelectUnlockPage })));
const OneYearCapsulePage = lazy(() => import("@/pages/CreateCapsulePages").then((m) => ({ default: m.OneYearCapsulePage })));
const ThreeYearCapsulePage = lazy(() => import("@/pages/CreateCapsulePages").then((m) => ({ default: m.ThreeYearCapsulePage })));
const CustomDateCapsulePage = lazy(() => import("@/pages/CreateCapsulePages").then((m) => ({ default: m.CustomDateCapsulePage })));
const QrScannerPage = lazy(() => import("@/pages/QrScannerPage").then((m) => ({ default: m.QrScannerPage })));
const CommunityHintsPage = lazy(() => import("@/pages/HintsAndSharePages").then((m) => ({ default: m.CommunityHintsPage })));
const GhostRadarSharingPage = lazy(() => import("@/pages/HintsAndSharePages").then((m) => ({ default: m.GhostRadarSharingPage })));
const UserProfilePage = lazy(() => import("@/pages/ProfileAndLibraryPages").then((m) => ({ default: m.UserProfilePage })));
const MyCreatedCapsulesPage = lazy(() => import("@/pages/ProfileAndLibraryPages").then((m) => ({ default: m.MyCreatedCapsulesPage })));
const MyDiscoveredCapsulesPage = lazy(() => import("@/pages/ProfileAndLibraryPages").then((m) => ({ default: m.MyDiscoveredCapsulesPage })));
const PrivacySettingsPage = lazy(() => import("@/pages/ProfileAndLibraryPages").then((m) => ({ default: m.PrivacySettingsPage })));
const DeleteAccountPage = lazy(() => import("@/pages/ProfileAndLibraryPages").then((m) => ({ default: m.DeleteAccountPage })));
const ReportContentPage = lazy(() => import("@/pages/SafetyAndAdminPages").then((m) => ({ default: m.ReportContentPage })));
const AdminDashboardPage = lazy(() => import("@/pages/SafetyAndAdminPages").then((m) => ({ default: m.AdminDashboardPage })));
const ModerationDashboardPage = lazy(() => import("@/pages/SafetyAndAdminPages").then((m) => ({ default: m.ModerationDashboardPage })));
const PrivacyPolicyPage = lazy(() => import("@/pages/LegalAndContactPages").then((m) => ({ default: m.PrivacyPolicyPage })));
const TermsAndConditionsPage = lazy(() => import("@/pages/LegalAndContactPages").then((m) => ({ default: m.TermsAndConditionsPage })));
const CommunityGuidelinesPage = lazy(() => import("@/pages/LegalAndContactPages").then((m) => ({ default: m.CommunityGuidelinesPage })));
const ContactGrievancePage = lazy(() => import("@/pages/LegalAndContactPages").then((m) => ({ default: m.ContactGrievancePage })));

function PageLoader() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 text-center text-xs font-semibold text-[var(--ink-secondary)]">
      Loading Vanrah...
    </div>
  );
}

export function AppRoutes() {
  return (
    <WorldProvider>
      <Layout>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/onboarding" element={<OnboardingPage />} />
            <Route path="/radar" element={<RadarPage />} />
            <Route path="/nearby" element={<NearbyEchoesPage />} />
            <Route path="/discover/:id" element={<CapsuleDiscoveryPage />} />
            <Route path="/player/:id" element={<AudioPlayerPage />} />
            <Route path="/create" element={<CreateCapsulePage />} />
            <Route path="/create/record" element={<RecordAudioPage />} />
            <Route path="/create/upload" element={<UploadAudioPage />} />
            <Route path="/create/location" element={<SelectLocationPage />} />
            <Route path="/create/unlock" element={<SelectUnlockPage />} />
            <Route path="/capsules/one-year" element={<OneYearCapsulePage />} />
            <Route path="/capsules/three-year" element={<ThreeYearCapsulePage />} />
            <Route path="/capsules/custom-date" element={<CustomDateCapsulePage />} />
            <Route path="/countdown/:id" element={<CapsuleCountdownPage />} />
            <Route path="/countdowns" element={<TimeCapsulesOverviewPage />} />
            <Route path="/qr" element={<QrScannerPage />} />
            <Route path="/hints" element={<CommunityHintsPage />} />
            <Route path="/profile" element={<UserProfilePage />} />
            <Route path="/my-capsules" element={<MyCreatedCapsulesPage />} />
            <Route path="/my-discoveries" element={<MyDiscoveredCapsulesPage />} />
            <Route path="/share" element={<GhostRadarSharingPage />} />
            <Route path="/report" element={<ReportContentPage />} />
            <Route path="/report/:capsuleId" element={<ReportContentPage />} />
            <Route path="/settings/privacy" element={<PrivacySettingsPage />} />
            <Route path="/settings/delete-account" element={<DeleteAccountPage />} />
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/moderation" element={<ModerationDashboardPage />} />
            <Route path="/legal/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/legal/terms" element={<TermsAndConditionsPage />} />
            <Route path="/legal/guidelines" element={<CommunityGuidelinesPage />} />
            <Route path="/contact" element={<ContactGrievancePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        <Toaster position="top-center" richColors closeButton />
      </Layout>
    </WorldProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <CapsuleComposerProvider>
          <AppRoutes />
        </CapsuleComposerProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
