import React, { Suspense, lazy } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AppProvider } from "./context/AppContext";
import { AnalysisProvider } from "./context/AnalysisContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import GlobalBackground from "./components/GlobalBackground";
import CustomCursor from "./components/CustomCursor";

const Intro = lazy(() => import("./pages/Intro"));
const Login = lazy(() => import("./pages/Login"));
const Shell = lazy(() => import("./components/layout/Shell"));
const CommandCenter = lazy(() => import("./pages/CommandCenter"));
const DigitalTwin = lazy(() => import("./pages/DigitalTwin"));
const LiveMonitoring = lazy(() => import("./pages/LiveMonitoring"));
const VideoIntelligence = lazy(() => import("./pages/VideoIntelligence"));
const PPE = lazy(() => import("./pages/PPE"));
const RestrictedZones = lazy(() => import("./pages/RestrictedZones"));
const MachineProximity = lazy(() => import("./pages/MachineProximity"));
const PredictiveRisk = lazy(() => import("./pages/PredictiveRisk"));
const Incidents = lazy(() => import("./pages/Incidents"));
const Analytics = lazy(() => import("./pages/Analytics"));
const Compliance = lazy(() => import("./pages/Compliance"));
const Metrics = lazy(() => import("./pages/Metrics"));
const Workforce = lazy(() => import("./pages/Workforce"));
const Reports = lazy(() => import("./pages/Reports"));
const Settings = lazy(() => import("./pages/Settings"));
const Copilot = lazy(() => import("./pages/Copilot"));

function LoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center text-silver text-sm gap-2">
      <span className="inline-block w-4 h-4 rounded-full border-2 border-gold/30 border-t-gold spin-slow" />
      Loading…
    </div>
  );
}

function AnimatedRoutes() {
  const location = useLocation();
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        initial={reduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduced ? { opacity: 1 } : { opacity: 0, y: -8 }}
        transition={{ duration: reduced ? 0 : 0.32, ease: [0.2, 0.7, 0.2, 1] }}
        style={{ position: "relative", zIndex: 1, minHeight: "100vh" }}
      >
        <Suspense fallback={<LoadingFallback />}>
          <Routes location={location}>
            <Route path="/" element={<Intro />} />
            <Route path="/app" element={<Navigate to="/app/command" replace />} />
            <Route element={<Shell />}>
              <Route path="/app/command" element={<CommandCenter />} />
              <Route path="/app/twin" element={<DigitalTwin />} />
              <Route path="/app/monitoring" element={<LiveMonitoring />} />
              <Route path="/video-intelligence" element={<VideoIntelligence />} />
              <Route path="/app/ppe" element={<PPE />} />
              <Route path="/app/zones" element={<RestrictedZones />} />
              <Route path="/app/proximity" element={<MachineProximity />} />
              <Route path="/app/risk" element={<PredictiveRisk />} />
              <Route path="/app/incidents" element={<Incidents />} />
              <Route path="/app/analytics" element={<Analytics />} />
              <Route path="/app/compliance" element={<Compliance />} />
              <Route path="/app/metrics" element={<Metrics />} />
              <Route path="/app/workforce" element={<Workforce />} />
              <Route path="/app/reports" element={<Reports />} />
              <Route path="/app/settings" element={<Settings />} />
              <Route path="/app/copilot" element={<Copilot />} />
            </Route>
            <Route path="/command" element={<Navigate to="/app/command" replace />} />
            <Route path="/login" element={<Navigate to="/app/command" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
}

/** The landing page is public. All dashboard routes need a signed-in user. */
function Gate() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingFallback />;

  const isLanding = location.pathname === "/";
  if (!user && !isLanding) {
    return (
      <Suspense fallback={<LoadingFallback />}>
        <Login />
      </Suspense>
    );
  }

  return (
    <AppProvider>
      <AnalysisProvider>
        <AnimatedRoutes />
      </AnalysisProvider>
    </AppProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <GlobalBackground />
      <CustomCursor />
      <Gate />
    </AuthProvider>
  );
}
