import React, { useState } from 'react';
import {
  Bot, ShieldCheck, MapPin, TrendingUp, Lock, User,
  X, ArrowRight, Layers, Truck, BarChart3
} from 'lucide-react';
import { Turnstile } from '@marsidev/react-turnstile';
import Footer from '../components/Footer';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || '';

const LandingPage = ({ onLoginSuccess }) => {
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError('Please complete the human verification check.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, turnstileToken }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.detail || 'Invalid credentials.');
      } else {
        localStorage.setItem('admin_token', data.token);
        localStorage.setItem('admin_user', data.username);
        setShowLoginModal(false);
        onLoginSuccess(data.username);
      }
    } catch {
      setError('Unable to reach server. Make sure backend is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-white">
      {/* ==================== NAVBAR ==================== */}
      <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="bg-indigo-600 p-2 rounded-xl">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg font-extrabold tracking-tight">
              Supply Chain <span className="text-indigo-400">AI</span>
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-300">
            <a href="#overview" className="hover:text-white transition">Overview</a>
            <a href="#features" className="hover:text-white transition">Features</a>
            <a href="#architecture" className="hover:text-white transition">Dual-Agent AI</a>
          </nav>

          <button
            onClick={() => {
              setError('');
              setShowLoginModal(true);
            }}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold px-4 py-2 rounded-xl shadow transition"
          >
            <Lock className="w-4 h-4" />
            Admin Login
          </button>
        </div>
      </header>

      {/* ==================== HERO / MAIN SECTION ==================== */}
      <section id="overview" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
        <div className="space-y-6">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-bold">
            <Layers className="w-3.5 h-3.5" /> Event-Driven Multi-Agent Logistics Platform
          </span>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Smart Supply Chain with <span className="text-indigo-400">Human-in-the-Loop</span> AI
          </h1>

          <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
            Automated warehouse monitoring, live OSRM road routing, dynamic procurement &amp; fuel cost estimation, and on-demand global market intelligence — built for zero-waste logistics operations.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              onClick={() => {
                setError('');
                setShowLoginModal(true);
              }}
              className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm px-6 py-3 rounded-xl shadow-lg transition"
            >
              Launch Control Center <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="#features"
              className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-sm px-6 py-3 rounded-xl transition"
            >
              Explore Features
            </a>
          </div>
        </div>

        {/* HERO VISUALS / IMAGES */}
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl relative group">
            <img
              src="https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1000&q=80"
              alt="Automated Smart Warehouse"
              className="w-full h-56 sm:h-64 object-cover group-hover:scale-105 transition duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent flex items-end p-4">
              <div>
                <p className="text-xs font-bold text-indigo-400 uppercase">Central Warehouse</p>
                <p className="text-sm font-semibold text-white">Real-time Inventory &amp; Auto-Restock Guardrails</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl overflow-hidden border border-slate-800 shadow-xl relative group">
            <img
              src="https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=600&q=80"
              alt="Fleet Logistics & Routing"
              className="w-full h-36 sm:h-40 object-cover group-hover:scale-105 transition duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent flex items-end p-3">
              <p className="text-xs font-bold text-white">Live OSRM Fleet Tracking</p>
            </div>
          </div>

          <div className="rounded-2xl overflow-hidden border border-slate-800 shadow-xl relative group">
            <img
              src="https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=600&q=80"
              alt="AI Market Analytics"
              className="w-full h-36 sm:h-40 object-cover group-hover:scale-105 transition duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent flex items-end p-3">
              <p className="text-xs font-bold text-white">Global Market Intelligence</p>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== FEATURES SECTION ==================== */}
      <section id="features" className="bg-slate-900/50 border-y border-slate-800/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Core Platform Capabilities</h2>
            <p className="text-sm text-slate-400 mt-2">
              Designed to prevent stockouts, optimize API usage, and give admins full financial visibility before dispatch.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 hover:border-indigo-500/50 transition">
              <div className="bg-indigo-500/10 w-11 h-11 rounded-xl flex items-center justify-center text-indigo-400 mb-4">
                <Bot className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white text-base">Event-Driven Agent 1</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Zero-Cost Pre-Check ensures LLM calls only trigger when stock drops below Min Threshold and an idle truck is ready.
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 hover:border-emerald-500/50 transition">
              <div className="bg-emerald-500/10 w-11 h-11 rounded-xl flex items-center justify-center text-emerald-400 mb-4">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white text-base">AI Approval Stack</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Human-in-the-loop control: review Goods Cost + Transport Cost before approving dispatch. Stock updates strictly on delivery.
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 hover:border-amber-500/50 transition">
              <div className="bg-amber-500/10 w-11 h-11 rounded-xl flex items-center justify-center text-amber-400 mb-4">
                <MapPin className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white text-base">Live OSRM Routing</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Interactive Leaflet map with actual driving routes, live distance badges, and admin-configurable ₹/km fuel rates.
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 hover:border-cyan-500/50 transition">
              <div className="bg-cyan-500/10 w-11 h-11 rounded-xl flex items-center justify-center text-cyan-400 mb-4">
                <TrendingUp className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white text-base">On-Demand Agent 2</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Scans live global &amp; Indian business news on click to flag supply chain disruptions and recommend high-demand stock.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== DUAL-AGENT ARCHITECTURE STRIP ==================== */}
      <section id="architecture" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-gradient-to-r from-indigo-950/80 to-slate-900 border border-indigo-500/20 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2">
            <h3 className="text-xl font-extrabold text-white flex items-center gap-2">
              <Truck className="w-5 h-5 text-indigo-400" /> Ready to manage your warehouse?
            </h3>
            <p className="text-sm text-slate-300">
              Sign in to the Admin Control Center to monitor live shipments, approve AI proposals, and scan market trends.
            </p>
          </div>
          <button
            onClick={() => {
              setError('');
              setShowLoginModal(true);
            }}
            className="shrink-0 inline-flex items-center gap-2 bg-white hover:bg-slate-200 text-slate-950 font-extrabold text-sm px-6 py-3 rounded-xl shadow transition"
          >
            <BarChart3 className="w-4 h-4" /> Open Admin Portal
          </button>
        </div>
      </section>

      <Footer />

      {/* ==================== ADMIN LOGIN MODAL ==================== */}
      {showLoginModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 sm:p-8 shadow-2xl max-w-md w-full relative">
            <button
              onClick={() => setShowLoginModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="text-xl font-bold text-white">Admin Portal Login</h2>
            <p className="text-xs text-slate-400 mt-1">Sign in with your authorized warehouse credentials.</p>

            {error && (
              <div className="mt-4 bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-3.5 py-2.5 rounded-lg">
                {error}
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Username</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter admin username"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {TURNSTILE_SITE_KEY && (
                <div className="flex justify-center pt-1">
                  <Turnstile
                    siteKey={TURNSTILE_SITE_KEY}
                    onSuccess={(token) => setTurnstileToken(token)}
                    onExpire={() => setTurnstileToken('')}
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-sm py-2.5 rounded-xl shadow-lg transition"
              >
                {loading ? 'Verifying...' : 'Sign In to Dashboard'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default LandingPage;