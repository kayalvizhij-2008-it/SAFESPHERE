import React, { Suspense, lazy } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AppProvider } from "./context/AppContext";
import GlobalBackground from "./components/GlobalBackground";
import CustomCursor from "./components/CustomCursor";

const Intro = lazy(() => import("./pages/Intro"));
const Shell = lazy(() => import("./components/layout/Shell"));
const CommandCenter = lazy(() => import("./pages/CommandCenter"));
const DigitalTwin = lazy(() => import("./pages/DigitalTwin"));
const LiveMonitoring = lazy(() => import("./pages/LiveMonitoring"));
const PPE = lazy(() => import("./pages/PPE"));
const RestrictedZones = lazy(() => import("./pages/RestrictedZones"));
const MachineProximity = lazy(() => import("./pages/MachineProximity"));
const PredictiveRisk = lazy(() => import("./pages/PredictiveRisk"));
const Incidents = lazy(() => import("./pages/Incidents"));
const Analytics = lazy(() => import("./pages/Analytics"));
const Compliance = lazy(() => import("./pages/Compliance"));
const Workforce = lazy(() => import("./pages/Workforce"));
const Reports = lazy(() => import("./pages/Reports"));
const Settings = lazy(() => import("./pages/Settings"));
const Copilot = lazy(() => import("./pages/Copilot"));

function LoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center text-steel text-sm">
      Loading…
    </div>
  );
}

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        style={{ position: "relative", zIndex: 1 }}
      >
        <Suspense fallback={<LoadingFallback />}>
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<Intro />} />
            <Route path="/app" element={<Shell />}>
              <Route index element={<Navigate to="command" replace />} />
              <Route path="command" element={<CommandCenter />} />
              <Route path="twin" element={<DigitalTwin />} />
              <Route path="monitoring" element={<LiveMonitoring />} />
              <Route path="ppe" element={<PPE />} />
              <Route path="zones" element={<RestrictedZones />} />
              <Route path="proximity" element={<MachineProximity />} />
              <Route path="risk" element={<PredictiveRisk />} />
              <Route path="incidents" element={<Incidents />} />
              <Route path="analytics" element={<Analytics />} />
              <Route path="compliance" element={<Compliance />} />
              <Route path="workforce" element={<Workforce />} />
              <Route path="reports" element={<Reports />} />
              <Route path="settings" element={<Settings />} />
              <Route path="copilot" element={<Copilot />} />
            </Route>
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <AppProvider>
      <GlobalBackground />
      <CustomCursor />
      <AnimatedRoutes />
    </AppProvider>
  );
}
