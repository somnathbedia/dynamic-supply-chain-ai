import React, { useState, useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Polyline, Tooltip, Marker, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { authFetch } from '../api';

const warehouseIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-blue.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
  iconSize: [25, 41], iconAnchor: [12, 41]
});

const vendorIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-orange.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
  iconSize: [25, 41], iconAnchor: [12, 41]
});

const RecenterMap = ({ center, zoom }) => {
  const map = useMap();
  useEffect(() => {
    if (center) map.setView(center, zoom);
  }, [center[0], center[1], zoom, map]);
  return null;
};

const Tracking = () => {
  const [warehouse, setWarehouse] = useState(null);
  const [vendors, setVendors] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [activeRoutes, setActiveRoutes] = useState([]);

  // Pagination state for Completed Deliveries
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  const fetchData = async () => {
    try {
      const [locData, venData, shipData] = await Promise.all([
        authFetch('/api/locations'),
        authFetch('/api/vendors'),
        authFetch('/api/shipments')
      ]);

      const w = Array.isArray(locData) && locData.find(l => l.type === 'warehouse');
      if (w) setWarehouse(w);
      if (Array.isArray(venData)) setVendors(venData);
      if (Array.isArray(shipData)) setShipments(shipData);
    } catch (err) {
      console.error('Tracking Fetch Error:', err);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

  const activeShipments = useMemo(
    () => shipments.filter(s => s.delivery_status === 'In Transit'),
    [shipments]
  );

  const completedShipments = useMemo(
    () => shipments.filter(s => s.delivery_status !== 'In Transit').reverse(),
    [shipments]
  );

  const totalPages = Math.max(1, Math.ceil(completedShipments.length / itemsPerPage));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  const paginatedCompleted = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return completedShipments.slice(startIndex, startIndex + itemsPerPage);
  }, [completedShipments, currentPage]);

  const routeKey = useMemo(
    () => activeShipments.map(s => `${s.truck_id}-${s.source_vendor}-${s.distance}`).join('|'),
    [activeShipments]
  );

  useEffect(() => {
    const fetchRoutes = async () => {
      if (!warehouse || vendors.length === 0 || activeShipments.length === 0) {
        setActiveRoutes([]);
        return;
      }

      const newRoutes = [];
      for (const s of activeShipments) {
        if (!s.source_vendor) continue;
        const vendor = vendors.find(
          v => v.name.trim().toLowerCase() === s.source_vendor.trim().toLowerCase()
        );
        if (vendor) {
          try {
            const res = await fetch(
              `https://router.project-osrm.org/route/v1/driving/${vendor.lng},${vendor.lat};${warehouse.lng},${warehouse.lat}?overview=full&geometries=geojson`
            );
            const data = await res.json();
            if (data.routes && data.routes.length > 0) {
              const roadCoordinates = data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
              const km = (data.routes[0].distance / 1000).toFixed(1);
              newRoutes.push({
                truck_id: s.truck_id,
                path: roadCoordinates,
                items: s.assigned_items,
                distance: `${km} km`,
                trip_cost: s.trip_cost || Math.round(Number(km) * 22)
              });
            } else {
              newRoutes.push({
                truck_id: s.truck_id,
                path: [[vendor.lat, vendor.lng], [warehouse.lat, warehouse.lng]],
                items: s.assigned_items,
                distance: s.distance || 'Est.',
                trip_cost: s.trip_cost || 0
              });
            }
          } catch {
            newRoutes.push({
              truck_id: s.truck_id,
              path: [[vendor.lat, vendor.lng], [warehouse.lat, warehouse.lng]],
              items: s.assigned_items,
              distance: s.distance || 'Est.',
              trip_cost: s.trip_cost || 0
            });
          }
        }
      }
      setActiveRoutes(newRoutes);
    };

    fetchRoutes();
  }, [routeKey, warehouse?.lat, warehouse?.lng, vendors.length]);

  const markAsDelivered = async (truck_id) => {
    try {
      await authFetch(`/api/shipments/deliver/${truck_id}`, { method: 'PUT' });
      fetchData();
    } catch (err) {
      alert(err.message);
    }
  };

  const mapCenter = warehouse ? [warehouse.lat, warehouse.lng] : [20.5937, 78.9629];
  const mapZoom = warehouse ? 5 : 4;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">Multi-Vendor Live Tracking</h1>
        <p className="text-sm text-slate-500 mt-1">
          Live OSRM road routes with Google Maps-style distance & fuel cost badges.
        </p>
      </div>

      <div className="h-[380px] sm:h-[480px] w-full rounded-xl overflow-hidden border-2 border-slate-800 shadow-lg relative z-0">
        <MapContainer center={mapCenter} zoom={mapZoom} style={{ height: '100%', width: '100%' }}>
          <RecenterMap center={mapCenter} zoom={mapZoom} />
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="&copy; OpenStreetMap contributors"
          />

          {warehouse && (
            <Marker position={[warehouse.lat, warehouse.lng]} icon={warehouseIcon}>
              <Tooltip permanent direction="top" className="font-bold text-blue-800">
                CENTRAL WAREHOUSE ({warehouse.name})
              </Tooltip>
            </Marker>
          )}

          {vendors.map(v => (
            <Marker key={v._id} position={[v.lat, v.lng]} icon={vendorIcon}>
              <Tooltip direction="bottom"><b>Vendor:</b> {v.name}<br />{v.city}</Tooltip>
            </Marker>
          ))}

          {activeRoutes.map((route, i) => (
            <Polyline key={i} positions={route.path} color="#10b981" weight={5} opacity={0.9}>
              <Tooltip permanent direction="center" className="gmap-distance-tooltip">
                🚚 {route.truck_id} • {route.distance} • ₹{route.trip_cost.toLocaleString('en-IN')}
              </Tooltip>
            </Polyline>
          ))}
        </MapContainer>
      </div>

      {/* ACTIVE SHIPMENTS */}
      <div className="bg-white rounded-xl shadow-sm overflow-hidden border border-slate-200">
        <div className="bg-slate-900 p-4">
          <h3 className="text-base font-bold text-white">Active Shipments In Transit ({activeShipments.length})</h3>
        </div>
        <div className="p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-slate-200 text-slate-600">
                <th className="p-3">Truck ID</th>
                <th className="p-3">Source Vendor</th>
                <th className="p-3">Assigned Cargo</th>
                <th className="p-3">Distance</th>
                <th className="p-3">Est. Fuel Cost</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {activeShipments.length === 0 ? (
                <tr>
                  <td colSpan="6" className="p-5 text-center text-slate-500 italic">
                    No active trucks on the road. Approve a pending AI order from Dashboard to dispatch.
                  </td>
                </tr>
              ) : (
                activeShipments.map((truck, i) => (
                  <tr key={truck._id || i} className="border-b hover:bg-slate-50">
                    <td className="p-3 font-bold text-slate-800">{truck.truck_id}</td>
                    <td className="p-3 font-semibold text-indigo-600">{truck.source_vendor || 'Unknown'}</td>
                    <td className="p-3 font-medium text-slate-700">{truck.assigned_items}</td>
                    <td className="p-3 text-blue-600 font-mono text-xs">{truck.distance}</td>
                    <td className="p-3 text-emerald-700 font-mono font-bold text-xs">
                      ₹{(truck.trip_cost || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="p-3">
                      <button
                        onClick={() => markAsDelivered(truck.truck_id)}
                        className="bg-slate-900 hover:bg-slate-800 text-white text-xs px-3.5 py-2 rounded-lg shadow transition"
                      >
                        Mark Delivered ✅
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* COMPLETED DELIVERIES HISTORY WITH PAGINATION */}
      <div className="bg-white rounded-xl shadow-sm overflow-hidden border border-slate-200">
        <div className="bg-emerald-900 p-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Completed Deliveries History ({completedShipments.length})</h3>
          {completedShipments.length > 0 && (
            <span className="text-xs text-emerald-200 font-medium">
              Page {currentPage} of {totalPages}
            </span>
          )}
        </div>
        <div className="p-4 overflow-x-auto">
          {completedShipments.length === 0 ? (
            <p className="text-sm text-slate-500 italic text-center py-4">No completed deliveries yet.</p>
          ) : (
            <>
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="p-2.5">Truck ID</th>
                    <th className="p-2.5">Vendor</th>
                    <th className="p-2.5">Cargo</th>
                    <th className="p-2.5">Distance</th>
                    <th className="p-2.5">Trip Cost</th>
                    <th className="p-2.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedCompleted.map((s, idx) => (
                    <tr key={s._id || idx} className="border-b last:border-0 text-slate-600">
                      <td className="p-2.5 font-bold text-slate-800">{s.truck_id}</td>
                      <td className="p-2.5">{s.source_vendor}</td>
                      <td className="p-2.5">{s.assigned_items}</td>
                      <td className="p-2.5 font-mono text-xs">{s.distance}</td>
                      <td className="p-2.5 font-mono text-xs font-semibold text-emerald-700">
                        ₹{(s.trip_cost || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="p-2.5 text-xs font-bold text-emerald-600">{s.delivery_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* PAGINATION CONTROLS */}
              {totalPages > 1 && (
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <button
                    onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                    disabled={currentPage === 1}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    Previous
                  </button>
                  <span className="text-xs text-slate-500 font-medium">
                    Showing {(currentPage - 1) * itemsPerPage + 1}–{Math.min(currentPage * itemsPerPage, completedShipments.length)} of {completedShipments.length}
                  </span>
                  <button
                    onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                    disabled={currentPage === totalPages}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Tracking;
