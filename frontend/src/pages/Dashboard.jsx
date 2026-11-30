import React, { useState, useEffect } from 'react';
import {
  Truck, AlertTriangle, IndianRupee, CheckCircle, XCircle,
  Sparkles, Clock, Globe, TrendingUp, ExternalLink
} from 'lucide-react';
import { authFetch } from '../api';

const Dashboard = ({ onTriggerAi, aiChecking, onOrderApproved }) => {
  const [inventory, setInventory] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [pendingOrders, setPendingOrders] = useState([]);
  const [actionLoading, setActionLoading] = useState(null);

  const [marketLogs, setMarketLogs] = useState([]);
  const [scanningNews, setScanningNews] = useState(false);

  const loadStats = async () => {
    try {
      const [inv, ship, pending] = await Promise.all([
        authFetch('/api/inventory'),
        authFetch('/api/shipments'),
        authFetch('/api/pending-orders'),
      ]);
      if (Array.isArray(inv)) setInventory(inv);
      if (Array.isArray(ship)) setShipments(ship);
      if (Array.isArray(pending)) setPendingOrders(pending);
    } catch (err) {
      console.error('Dashboard fetch error:', err);
    }
  };

  const loadMarketLogs = async () => {
    try {
      const data = await authFetch('/api/market-intelligence');
      if (Array.isArray(data)) setMarketLogs(data);
    } catch (err) {
      console.error('Market Logs Fetch Error:', err);
    }
  };

  useEffect(() => {
    loadStats();
    loadMarketLogs();
    const interval = setInterval(loadStats, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleScanGlobalTrends = async () => {
    setScanningNews(true);
    try {
      const res = await authFetch('/api/market-intelligence/scan', { method: 'POST' });
      if (res.error) alert(res.error);
      else loadMarketLogs();
    } catch (err) {
      alert(err.message);
    } finally {
      setScanningNews(false);
    }
  };

  const handleApprove = async (orderId) => {
    setActionLoading(orderId);
    try {
      const res = await authFetch(`/api/pending-orders/${orderId}/approve`, { method: 'POST' });
      if (res.error) {
        alert(res.error);
      } else {
        if (onOrderApproved) onOrderApproved(res.order_details);
        loadStats();
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (orderId) => {
    setActionLoading(orderId);
    try {
      await authFetch(`/api/pending-orders/${orderId}/reject`, { method: 'DELETE' });
      loadStats();
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const lowStockItems = inventory.filter((i) => i.status === 'Low Stock');
  const activeShipments = shipments.filter((s) => s.delivery_status === 'In Transit');
  const totalSpend = shipments.reduce(
    (sum, s) => sum + (Number(s.total_cost) || Number(s.trip_cost) || 0),
    0
  );
  const latestIntel = marketLogs[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">Operations Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">
            Approve AI restock proposals, track goods + transport costs, and monitor global market trends.
          </p>
        </div>
        <button
          onClick={async () => {
            if (onTriggerAi) await onTriggerAi();
            loadStats();
          }}
          disabled={aiChecking}
          className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-sm px-5 py-2.5 rounded-xl shadow-md transition"
        >
          <Sparkles className={`w-4 h-4 ${aiChecking ? 'animate-spin' : ''}`} />
          {aiChecking ? 'Running AI Scan...' : 'Trigger AI Check Now'}
        </button>
      </div>

      {/* KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Pending Approvals</p>
            <p className="text-3xl font-extrabold text-indigo-600 mt-1">{pendingOrders.length}</p>
          </div>
          <div className="bg-indigo-50 p-3 rounded-xl text-indigo-600"><Clock className="w-6 h-6" /></div>
        </div>

        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Low Stock Alerts</p>
            <p className="text-3xl font-extrabold text-red-600 mt-1">{lowStockItems.length}</p>
          </div>
          <div className="bg-red-50 p-3 rounded-xl text-red-600"><AlertTriangle className="w-6 h-6" /></div>
        </div>

        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Active Shipments</p>
            <p className="text-3xl font-extrabold text-amber-600 mt-1">{activeShipments.length}</p>
          </div>
          <div className="bg-amber-50 p-3 rounded-xl text-amber-600"><Truck className="w-6 h-6" /></div>
        </div>

        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Total Procurement + Fuel</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">
              ₹{totalSpend.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="bg-emerald-50 p-3 rounded-xl text-emerald-600"><IndianRupee className="w-6 h-6" /></div>
        </div>
      </div>

      {/* AI PENDING APPROVAL STACK */}
      <div className="bg-white rounded-xl shadow-sm border-2 border-indigo-200 overflow-hidden">
        <div className="bg-indigo-950 px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400" />
            <h3 className="font-bold text-white text-sm">
              AI Order Approval Stack ({pendingOrders.length} Pending)
            </h3>
          </div>
          <span className="text-xs text-indigo-200 hidden sm:inline">
            Review goods cost & transport estimate before dispatch
          </span>
        </div>

        <div className="p-4">
          {pendingOrders.length === 0 ? (
            <p className="text-sm text-slate-500 italic py-4 text-center">
              No pending AI orders in the stack. Deduct stock in Inventory Manager to trigger an AI proposal.
            </p>
          ) : (
            <div className="space-y-3">
              {pendingOrders.map((order) => {
                const goodsCost = Number(order.goods_cost) || 0;
                const tripCost = Number(order.trip_cost) || 0;
                const totalCost = Number(order.total_cost) || goodsCost + tripCost;
                return (
                  <div
                    key={order._id}
                    className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-slate-900 text-base">
                          {order.qty}x {order.item}
                        </span>
                        <span className="text-xs font-semibold bg-indigo-100 text-indigo-700 px-2.5 py-0.5 rounded-full">
                          Vendor: {order.vendor}
                        </span>
                        <span className="text-xs font-mono bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full">
                          Truck: {order.truck_id} ({order.distance})
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                        <span className="bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded">
                          Goods: ₹{goodsCost.toLocaleString('en-IN')}
                        </span>
                        <span className="bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded">
                          Transport: ₹{tripCost.toLocaleString('en-IN')}
                        </span>
                        <span className="bg-emerald-100 text-emerald-800 font-bold px-2.5 py-0.5 rounded">
                          Total: ₹{totalCost.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{order.reason}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleApprove(order._id)}
                        disabled={actionLoading === order._id}
                        className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold px-4 py-2 rounded-lg shadow transition"
                      >
                        <CheckCircle className="w-4 h-4" />
                        Approve & Dispatch
                      </button>
                      <button
                        onClick={() => handleReject(order._id)}
                        disabled={actionLoading === order._id}
                        className="inline-flex items-center gap-1.5 bg-red-100 hover:bg-red-200 text-red-700 text-xs font-bold px-3.5 py-2 rounded-lg transition"
                      >
                        <XCircle className="w-4 h-4" />
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ACTIVE SHIPMENTS & INVENTORY HEALTH */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="bg-slate-900 px-5 py-3.5">
            <h3 className="font-bold text-white text-sm">Active Shipments In Transit</h3>
          </div>
          <div className="p-4 overflow-x-auto">
            {activeShipments.length === 0 ? (
              <p className="text-sm text-slate-500 italic py-4 text-center">No active trucks on the road right now.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-slate-500">
                    <th className="py-2 pr-3">Truck</th>
                    <th className="py-2 pr-3">Cargo</th>
                    <th className="py-2 pr-3">Distance</th>
                    <th className="py-2">Total Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {activeShipments.map((s, idx) => (
                    <tr key={s._id || idx} className="border-b last:border-0">
                      <td className="py-2.5 pr-3 font-bold text-slate-800">{s.truck_id}</td>
                      <td className="py-2.5 pr-3">{s.assigned_items}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-blue-600">{s.distance}</td>
                      <td className="py-2.5 font-mono text-xs font-bold text-emerald-700">
                        ₹{(Number(s.total_cost) || Number(s.trip_cost) || 0).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="bg-slate-900 px-5 py-3.5">
            <h3 className="font-bold text-white text-sm">Inventory Health Watch</h3>
          </div>
          <div className="p-4 overflow-x-auto">
            {inventory.length === 0 ? (
              <p className="text-sm text-slate-500 italic py-4 text-center">No products in inventory yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-slate-500">
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 pr-3">Unit Price</th>
                    <th className="py-2 pr-3">Stock / Max</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {inventory.map((item) => (
                    <tr key={item._id} className="border-b last:border-0">
                      <td className="py-2.5 pr-3 font-semibold text-slate-800">{item.name}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-slate-600">
                        ₹{(Number(item.unit_cost) || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs">{item.stock} / {item.max_capacity}</td>
                      <td className="py-2.5">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${item.status === 'Low Stock' ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* AGENT 2: GLOBAL NEWS & MARKET INTELLIGENCE */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="font-bold text-white text-sm">Agent 2: Global News & Market Trends</h3>
              <p className="text-xs text-slate-400">On-demand scan for global disruptions & high-demand product recommendations</p>
            </div>
          </div>
          <button
            onClick={handleScanGlobalTrends}
            disabled={scanningNews}
            className="inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs px-4 py-2 rounded-lg transition"
          >
            <TrendingUp className={`w-4 h-4 ${scanningNews ? 'animate-pulse' : ''}`} />
            {scanningNews ? 'Scanning Global News...' : 'Scan Global Trends'}
          </button>
        </div>

        <div className="p-5">
          {!latestIntel ? (
            <p className="text-sm text-slate-500 italic text-center py-6">
              No market intelligence scans yet. Click "Scan Global Trends" to activate Agent 2.
            </p>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <p className="text-sm text-slate-700 leading-relaxed">{latestIntel.summary}</p>
                <span
                  className={`shrink-0 px-3 py-1 rounded-full text-xs font-extrabold ${
                    latestIntel.risk_level === 'High'
                      ? 'bg-red-100 text-red-700'
                      : latestIntel.risk_level === 'Medium'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  Supply Risk: {latestIntel.risk_level}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="border border-emerald-200 bg-emerald-50/40 rounded-xl p-4">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 mb-3">
                    📦 Recommended Products to Stock
                  </h4>
                  <div className="space-y-2.5">
                    {latestIntel.recommended_to_stock?.map((rec, i) => (
                      <div key={i} className="bg-white p-3 rounded-lg border border-emerald-100 shadow-sm">
                        <p className="font-bold text-slate-800 text-sm">{rec.product}</p>
                        <p className="text-xs text-slate-600 mt-0.5">{rec.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="border border-amber-200 bg-amber-50/40 rounded-xl p-4">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-800 mb-2">
                      ⚠️ Global Supply Chain Alerts
                    </h4>
                    <ul className="list-disc list-inside space-y-1 text-xs text-slate-700">
                      {latestIntel.supply_alerts?.map((alert, i) => (
                        <li key={i}>{alert}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-4">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-2">
                      📰 Analyzed News Sources
                    </h4>
                    <div className="space-y-1.5">
                      {latestIntel.headlines?.map((h, i) => (
                        <a
                          key={i}
                          href={h.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-between text-xs text-indigo-600 hover:underline gap-2"
                        >
                          <span className="truncate">{h.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {marketLogs.length > 1 && (
                <div className="pt-3 border-t border-slate-200">
                  <p className="text-xs font-bold text-slate-500 mb-2">Recent Trend Scan History</p>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {marketLogs.slice(1).map((log) => (
                      <div key={log._id} className="text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-lg flex justify-between gap-4">
                        <span className="truncate">{log.summary}</span>
                        <span className="shrink-0 font-mono text-[11px] text-slate-400">
                          {new Date(log.created_at).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;