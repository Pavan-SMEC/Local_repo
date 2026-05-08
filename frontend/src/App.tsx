import { Routes, Route, Navigate } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { Background } from "./components/Background";
import { Home } from "./pages/Home";
import { HostLobby } from "./pages/HostLobby";
import { HostDashboard } from "./pages/HostDashboard";
import { Join } from "./pages/Join";
import { Report } from "./pages/Report";
import { SessionEnded } from "./pages/SessionEnded";

export default function App() {
  return (
    <>
      <Background />
      <AnimatePresence mode="wait">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/host/:room" element={<HostLobby />} />
          <Route path="/host/:room/live" element={<HostDashboard />} />
          <Route path="/host/:room/report" element={<Report />} />
          <Route path="/join/:room" element={<Join />} />
          <Route path="/ended/:room" element={<SessionEnded />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
    </>
  );
}
