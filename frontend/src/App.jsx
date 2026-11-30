import React, { useState, useEffect } from "react";
import { Routes, Route, Link, useLocation, Navigate } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  Map,
  Shield,
  LogOut,
  Menu,
  X,
  Bot,
  RefreshCw,
  BellRing,
} from "lucide-react";
import LandingPage from "./pages/LandingPage";
import Dashboard from "./pages/Dashboard";
import Inventory from "./pages/Inventory";
import Tracking from "./pages/Tracking";
import Admin from "./pages/Admin";
import { authFetch } from "./api";
import Footer from "./components/Footer";

const App = () => {
  const [adminUser, setAdminUser] = useState(
    () => localStorage.getItem("admin_user") || null,
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiLog, setAiLog] = useState("Monitoring warehouse & weather...");
  const [aiChecking, setAiChecking] = useState(false);
  const [orderAlert, setOrderAlert] = useState(null);

  const location = useLocation();

  useEffect(() => {
    const handleForceLogout = () => {
      setAdminUser(null);
      setOrderAlert(null);
    };
    window.addEventListener("auth-logout", handleForceLogout);
    return () => window.removeEventListener("auth-logout", handleForceLogout);
  }, []);

  const handleAiResult = (data) => {
    if (!data) return;
    if (data.decision) setAiLog(data.decision);
    if (data.pending_created && data.order_details) {
      setOrderAlert({ ...data.order_details, mode: "pending" });
    }
  };

  const triggerAiCheck = async () => {
    if (!localStorage.getItem("admin_token")) return;
    setAiChecking(true);
    try {
      const data = await authFetch("/api/ai-action");
      handleAiResult(data);
    } catch (err) {
      console.error("AI Check Error:", err);
    } finally {
      setAiChecking(false);
    }
  };

  // Sirf login par ek baar check hoga (30-second polling removed)
  useEffect(() => {
    if (!adminUser) return;
    triggerAiCheck();
  }, [adminUser]);

  const handleLogout = () => {
    localStorage.removeItem("admin_token");
    localStorage.removeItem("admin_user");
    setAdminUser(null);
    setOrderAlert(null);
    setMobileMenuOpen(false);
  };

  if (!adminUser) {
    return (
      <LandingPage onLoginSuccess={(username) => setAdminUser(username)} />
    );
  }

  const navItems = [
    { path: "/", label: "Dashboard", icon: LayoutDashboard },
    { path: "/inventory", label: "Inventory Manager", icon: Package },
    { path: "/tracking", label: "Live Map & Routes", icon: Map },
    { path: "/admin", label: "Admin Panel", icon: Shield },
  ];

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-slate-950 text-white p-4">
      <div className="flex items-center justify-between mb-6 px-2">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight">
            Supply Chain <span className="text-indigo-400">AI</span>
          </h2>
          <p className="text-xs text-slate-400">Admin: {adminUser}</p>
        </div>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden text-slate-400 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="space-y-1.5">
        {navItems.map(({ path, label, icon: Icon }) => {
          const active = location.pathname === path;
          return (
            <Link
              key={path}
              to={path}
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                active
                  ? "bg-indigo-600 text-white shadow"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-6 bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex-1 flex flex-col min-h-[160px]">
        <div className="flex items-center justify-between mb-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
            <Bot className="w-4 h-4" /> Live AI Action Log
          </span>
          <button
            onClick={triggerAiCheck}
            disabled={aiChecking}
            className="text-slate-400 hover:text-white transition"
            title="Run AI Check Now"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${aiChecking ? "animate-spin text-indigo-400" : ""}`}
            />
          </button>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed overflow-y-auto">
          {aiLog}
        </p>
      </div>

      <button
        onClick={handleLogout}
        className="mt-4 flex items-center justify-center gap-2 w-full bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 py-2.5 rounded-xl text-sm font-semibold transition"
      >
        <LogOut className="w-4 h-4" /> Logout
      </button>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className="hidden lg:block w-72 shrink-0 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">
            <SidebarContent />
          </div>
          <div
            className="flex-1 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-30 bg-slate-950 text-white px-4 h-14 flex items-center justify-between shadow">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-1.5 rounded-lg hover:bg-slate-800"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-base">
            Supply Chain <span className="text-indigo-400">AI</span>
          </span>
          <button
            onClick={handleLogout}
            className="text-xs text-red-400 font-semibold"
          >
            Logout
          </button>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Routes>
            <Route
              path="/"
              element={
                <Dashboard
                  onTriggerAi={triggerAiCheck}
                  aiChecking={aiChecking}
                  onOrderApproved={(details) =>
                    setOrderAlert({ ...details, mode: "approved" })
                  }
                />
              }
            />
            <Route
              path="/inventory"
              element={
                <Inventory
                  onTriggerAi={triggerAiCheck}
                  aiChecking={aiChecking}
                  onAiResult={handleAiResult}
                />
              }
            />
            <Route path="/tracking" element={<Tracking />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        
        </main>
      </div>

      {/* ORDER ALERT POPUP */}
      {orderAlert && (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-sm w-[calc(100vw-2.5rem)] bg-slate-900 text-white border-l-4 ${orderAlert.mode === "approved" ? "border-emerald-400" : "border-amber-400"} rounded-xl shadow-2xl p-4`}
        >
          <div className="flex items-start justify-between gap-3">
            <div
              className={`flex items-center gap-2 font-bold text-sm ${orderAlert.mode === "approved" ? "text-emerald-400" : "text-amber-400"}`}
            >
              <BellRing className="w-4 h-4" />
              {orderAlert.mode === "approved"
                ? "Order Approved & Dispatched!"
                : "AI Order Queued for Approval!"}
            </div>
            <button
              onClick={() => setOrderAlert(null)}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-2.5 space-y-1 text-xs text-slate-300">
            <p>
              <span className="text-slate-400">Cargo:</span>{" "}
              <b className="text-white">
                {orderAlert.qty}x {orderAlert.item}
              </b>
            </p>
            <p>
              <span className="text-slate-400">Source Vendor:</span>{" "}
              <b className="text-indigo-300">{orderAlert.vendor}</b>
            </p>
            <p>
              <span className="text-slate-400">Truck & Route:</span>{" "}
              <b className="text-amber-300">{orderAlert.truck_id}</b> (
              {orderAlert.distance} • ₹
              {(orderAlert.trip_cost || 0).toLocaleString("en-IN")})
            </p>
          </div>
          <div className="mt-3 flex gap-2">
            {orderAlert.mode === "pending" && (
              <Link
                to="/"
                onClick={() => setOrderAlert(null)}
                className="flex-1 text-center bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs py-1.5 rounded-lg transition"
              >
                Review in Dashboard
              </Link>
            )}
            <button
              onClick={() => setOrderAlert(null)}
              className="flex-1 bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs py-1.5 rounded-lg transition"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
