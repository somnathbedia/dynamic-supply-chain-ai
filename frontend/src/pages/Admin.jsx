import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { Trash2, Pencil, Check, X, Settings } from 'lucide-react';
import { authFetch } from '../api';

import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';
const DefaultIcon = L.icon({ iconUrl: icon, shadowUrl: iconShadow, iconSize: [25, 41], iconAnchor: [12, 41] });
L.Marker.prototype.options.icon = DefaultIcon;

const cityPresets = {
  'New Delhi': { lat: 28.6139, lng: 77.2090 },
  'Bengaluru': { lat: 12.9716, lng: 77.5946 },
  'Kolkata': { lat: 22.5726, lng: 88.3639 },
  'Hyderabad': { lat: 17.3850, lng: 78.4867 },
  'Ahmedabad': { lat: 23.0225, lng: 72.5714 },
  'Pune': { lat: 18.5204, lng: 73.8567 },
  'Jaipur': { lat: 26.9124, lng: 75.7873 },
  'Surat': { lat: 21.1702, lng: 72.8311 }
};

const Admin = () => {
  const [product, setProduct] = useState({
    name: '',
    stock: 0,
    status: 'Normal',
    max_capacity: 200,
    min_threshold: 50,
    unit_cost: 500,
    vendor: ''
  });
  const [truckId, setTruckId] = useState('');
  const [newVendor, setNewVendor] = useState({ name: '', city: '', lat: '', lng: '', cost_per_km: 22 });
  const [location, setLocation] = useState({ type: 'warehouse', lat: 23.3508, lng: 85.3993, name: 'Ranchi' });

  const [fleet, setFleet] = useState([]);
  const [activeShipments, setActiveShipments] = useState([]);
  const [savedWarehouse, setSavedWarehouse] = useState(null);
  const [vendorsList, setVendorsList] = useState([]);

  // Dynamic Default Logistics Rate & Inline Vendor Rate Edit
  const [defaultCostPerKm, setDefaultCostPerKm] = useState(22);
  const [editingVendorId, setEditingVendorId] = useState(null);
  const [vendorRateDraft, setVendorRateDraft] = useState('');

  const fetchData = async () => {
    try {
      const [flt, ship, locs, vens, settings] = await Promise.all([
        authFetch('/api/fleet'),
        authFetch('/api/shipments'),
        authFetch('/api/locations'),
        authFetch('/api/vendors'),
        authFetch('/api/settings')
      ]);

      if (Array.isArray(flt)) setFleet(flt);
      if (Array.isArray(ship)) setActiveShipments(ship);
      if (Array.isArray(locs)) {
        const w = locs.find(l => l.type === 'warehouse');
        if (w) setSavedWarehouse(w);
      }
      if (Array.isArray(vens)) {
        setVendorsList(vens);
        if (vens.length > 0 && !product.vendor) {
          setProduct(prev => ({ ...prev, vendor: vens[0].name }));
        }
      }
      if (settings?.cost_per_km) {
        setDefaultCostPerKm(settings.cost_per_km);
        setNewVendor(prev => ({ ...prev, cost_per_km: prev.cost_per_km || settings.cost_per_km }));
      }
    } catch (err) {
      console.error('Admin Fetch Error:', err);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleSaveDefaultRate = async (e) => {
    e.preventDefault();
    const data = await authFetch('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ cost_per_km: Number(defaultCostPerKm) })
    });
    alert(data.message || data.error);
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!product.vendor) return alert('Please register a manufacturer first!');
    const data = await authFetch('/api/inventory', {
      method: 'POST',
      body: JSON.stringify({
        ...product,
        unit_cost: Number(product.unit_cost) || 0
      })
    });
    alert(data.message || data.error);
    setProduct(prev => ({ ...prev, name: '', stock: 0 }));
    fetchData();
  };

  const handleAddTruck = async (e) => {
    e.preventDefault();
    const data = await authFetch('/api/trucks', { method: 'POST', body: JSON.stringify({ truck_id: truckId, capacity: 'Large' }) });
    alert(data.message || data.error);
    setTruckId('');
    fetchData();
  };

  const handleDeleteTruck = async (id, label) => {
    if (!window.confirm(`Remove truck "${label}" from fleet?`)) return;
    await authFetch(`/api/trucks/${id}`, { method: 'DELETE' });
    fetchData();
  };

  const handleCityPreset = (e) => {
    const selectedCity = e.target.value;
    if (cityPresets[selectedCity]) {
      setNewVendor(prev => ({ ...prev, city: selectedCity, lat: cityPresets[selectedCity].lat, lng: cityPresets[selectedCity].lng }));
    } else {
      setNewVendor(prev => ({ ...prev, city: '', lat: '', lng: '' }));
    }
  };

  const handleAddVendor = async (e) => {
    e.preventDefault();
    const data = await authFetch('/api/vendors', {
      method: 'POST',
      body: JSON.stringify({
        name: newVendor.name,
        city: newVendor.city,
        lat: parseFloat(newVendor.lat),
        lng: parseFloat(newVendor.lng),
        cost_per_km: Number(newVendor.cost_per_km) || defaultCostPerKm
      })
    });
    alert(data.message || data.error);
    if (!data.error) {
      setNewVendor({ name: '', city: '', lat: '', lng: '', cost_per_km: defaultCostPerKm });
      fetchData();
    }
  };

  const handleSaveVendorRate = async (id) => {
    const rate = Number(vendorRateDraft);
    if (isNaN(rate) || rate <= 0) return alert('Please enter a valid positive rate (₹/km).');
    const data = await authFetch(`/api/vendors/${id}/rate`, {
      method: 'PUT',
      body: JSON.stringify({ cost_per_km: rate })
    });
    if (data.error) alert(data.error);
    else {
      setEditingVendorId(null);
      setVendorRateDraft('');
      fetchData();
    }
  };

  const handleDeleteVendor = async (id, name) => {
    if (!window.confirm(`Remove manufacturer "${name}"?`)) return;
    await authFetch(`/api/vendors/${id}`, { method: 'DELETE' });
    fetchData();
  };

  const handleUpdateLocation = async (e) => {
    e.preventDefault();
    const data = await authFetch('/api/locations', { method: 'POST', body: JSON.stringify(location) });
    alert(data.message || data.error);
    fetchData();
  };

  const MapClickHandler = () => {
    useMapEvents({
      async click(e) {
        const { lat, lng } = e.latlng;
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
          const data = await res.json();
          const placeName = data.address?.city || data.address?.town || data.address?.state_district || data.address?.state || 'Custom Area';
          setLocation(prev => ({ ...prev, lat, lng, name: placeName }));
        } catch {
          setLocation(prev => ({ ...prev, lat, lng, name: 'Custom Location' }));
        }
      }
    });
    return <Marker position={[location.lat, location.lng]} />;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">Admin Control Panel</h1>
        <p className="text-sm text-slate-500 mt-1">Configure warehouse location, manufacturers, products, transport rates, and fleet.</p>
      </div>

      {/* DEFAULT FALLBACK LOGISTICS RATE */}
      <form
        onSubmit={handleSaveDefaultRate}
        className="bg-white p-4 rounded-xl shadow-sm border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3">
          <div className="bg-indigo-50 p-2.5 rounded-lg text-indigo-600">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-800">Default Logistics Rate (₹/km)</h3>
            <p className="text-xs text-slate-500">Used as fallback if a manufacturer does not have a custom ₹/km rate.</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <input
            type="number"
            min="1"
            required
            value={defaultCostPerKm}
            onChange={e => setDefaultCostPerKm(e.target.value)}
            className="w-24 p-2 border border-slate-300 rounded-lg text-sm font-mono font-bold"
          />
          <button
            type="submit"
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-xs font-bold transition"
          >
            Update Default
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="flex flex-col gap-6">
          {/* 1. ADD PRODUCT */}
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
            <h3 className="text-lg font-bold mb-4 border-b pb-2">1. Add New Product</h3>
            <form onSubmit={handleAddProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Product Name</label>
                  <input type="text" value={product.name} className="p-2 border rounded-lg w-full text-sm" required onChange={e => setProduct({ ...product, name: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Select Manufacturer</label>
                  <select className="p-2 border rounded-lg w-full bg-white text-sm" required value={product.vendor} onChange={e => setProduct({ ...product, vendor: e.target.value })}>
                    {vendorsList.map((v, i) => (
                      <option key={i} value={v.name}>
                        {v.name} ({v.city}) — ₹{v.cost_per_km || defaultCostPerKm}/km
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Stock</label>
                  <input type="number" value={product.stock} className="p-2 border rounded-lg w-full text-sm" required onChange={e => setProduct({ ...product, stock: parseInt(e.target.value) || 0 })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Min Limit</label>
                  <input type="number" value={product.min_threshold} className="p-2 border rounded-lg w-full text-sm" required onChange={e => setProduct({ ...product, min_threshold: parseInt(e.target.value) || 0 })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Max Cap</label>
                  <input type="number" value={product.max_capacity} className="p-2 border rounded-lg w-full text-sm" required onChange={e => setProduct({ ...product, max_capacity: parseInt(e.target.value) || 0 })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-700 mb-1">Unit Price (₹)</label>
                  <input type="number" min="0" value={product.unit_cost} className="p-2 border border-emerald-300 rounded-lg w-full text-sm font-mono" required onChange={e => setProduct({ ...product, unit_cost: parseInt(e.target.value) || 0 })} />
                </div>
                <button type="submit" className="col-span-2 sm:col-span-1 bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-800">Add Product</button>
              </div>
            </form>
          </div>

          {/* 2. REGISTER TRUCK */}
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
            <h3 className="text-lg font-bold mb-4 border-b pb-2">2. Register New Truck</h3>
            <form onSubmit={handleAddTruck} className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Truck ID</label>
                <input type="text" placeholder="e.g., TRK-5006" value={truckId} className="p-2 border rounded-lg w-full text-sm" required onChange={e => setTruckId(e.target.value)} />
              </div>
              <button type="submit" className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-blue-700">Register</button>
            </form>
          </div>

          {/* 3. REGISTER MANUFACTURER */}
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 border-t-4 border-indigo-500">
            <h3 className="text-lg font-bold mb-4 border-b pb-2">3. Register New Manufacturer</h3>
            <form onSubmit={handleAddVendor} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Manufacturer Name</label>
                  <input type="text" placeholder="e.g., Delhi Auto & Logistics" value={newVendor.name} onChange={e => setNewVendor({ ...newVendor, name: e.target.value })} className="p-2 border rounded-lg w-full text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Quick City Preset</label>
                  <select value={cityPresets[newVendor.city] ? newVendor.city : ''} onChange={handleCityPreset} className="p-2 border rounded-lg w-full bg-white text-sm">
                    <option value="">-- Select City (Auto Lat/Lng) --</option>
                    {Object.keys(cityPresets).map(city => <option key={city} value={city}>{city}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">City</label>
                  <input type="text" placeholder="New Delhi" value={newVendor.city} onChange={e => setNewVendor({ ...newVendor, city: e.target.value })} className="p-2 border rounded-lg w-full text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Lat</label>
                  <input type="number" step="any" placeholder="28.61" value={newVendor.lat} onChange={e => setNewVendor({ ...newVendor, lat: e.target.value })} className="p-2 border rounded-lg w-full text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Lng</label>
                  <input type="number" step="any" placeholder="77.20" value={newVendor.lng} onChange={e => setNewVendor({ ...newVendor, lng: e.target.value })} className="p-2 border rounded-lg w-full text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-amber-700 mb-1">Rate (₹/km)</label>
                  <input type="number" min="1" placeholder="22" value={newVendor.cost_per_km} onChange={e => setNewVendor({ ...newVendor, cost_per_km: e.target.value })} className="p-2 border border-amber-300 rounded-lg w-full text-sm font-mono" required />
                </div>
                <button type="submit" className="col-span-2 sm:col-span-1 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700">Add Vendor</button>
              </div>
            </form>
          </div>

          {/* 4. WAREHOUSE MAP */}
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 border-t-4 border-blue-500">
            <h3 className="text-lg font-bold mb-3 border-b pb-2">4. Set Central Warehouse Location</h3>
            <div className="h-[240px] w-full mb-3 rounded-lg overflow-hidden border border-slate-300 z-0">
              <MapContainer center={[20.5937, 78.9629]} zoom={4} style={{ height: '100%', width: '100%' }}>
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <MapClickHandler />
              </MapContainer>
            </div>
            <p className="text-xs text-slate-500 mb-3">Click anywhere on the map to set your Central Warehouse.</p>
            <form onSubmit={handleUpdateLocation} className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Detected City</label>
                <input type="text" className="p-2 border rounded-lg w-full bg-slate-100 font-bold text-sm" readOnly value={location.name} />
              </div>
              <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-blue-700">Save Warehouse</button>
            </form>
          </div>
        </div>

        {/* STATUS COLUMN */}
        <div className="flex flex-col gap-6">
          <div className="bg-slate-900 text-white p-5 rounded-xl shadow-sm">
            <h3 className="text-lg font-bold mb-3 text-blue-300 border-b border-slate-700 pb-2">Central Warehouse Status</h3>
            <div className="bg-slate-800 p-4 rounded-lg border-l-4 border-blue-400">
              <div className="flex justify-between items-center">
                <span className="font-bold text-blue-400 text-sm">Main Facility</span>
                <span className="text-xs bg-slate-700 px-2.5 py-1 rounded font-semibold">{savedWarehouse?.name || 'Not Set'}</span>
              </div>
              {savedWarehouse ? (
                <p className="text-xs mt-2 text-slate-400 font-mono">LAT: {savedWarehouse.lat.toFixed(4)} | LNG: {savedWarehouse.lng.toFixed(4)}</p>
              ) : (
                <p className="text-xs mt-1 text-red-400">Location not configured yet.</p>
              )}
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
            <h3 className="text-lg font-bold mb-3 border-b pb-2">Registered Manufacturers ({vendorsList.length})</h3>
            <div className="flex flex-col gap-2.5 max-h-[260px] overflow-auto">
              {vendorsList.map((v, i) => {
                const isEditing = editingVendorId === v._id;
                return (
                  <div key={v._id || i} className="bg-slate-50 p-3 rounded-lg border border-slate-200 flex justify-between items-center gap-2">
                    <div>
                      <span className="font-bold text-slate-800 text-sm block">{v.name}</span>
                      <span className="text-xs text-indigo-600 font-semibold">{v.city}</span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isEditing ? (
                        <>
                          <input
                            type="number"
                            min="1"
                            value={vendorRateDraft}
                            onChange={e => setVendorRateDraft(e.target.value)}
                            className="w-16 px-2 py-1 border border-indigo-400 rounded text-xs font-mono"
                            autoFocus
                          />
                          <button
                            onClick={() => handleSaveVendorRate(v._id)}
                            className="p-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded"
                            title="Save Rate"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setEditingVendorId(null)}
                            className="p-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded"
                            title="Cancel"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="text-xs font-mono font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
                            ₹{v.cost_per_km || defaultCostPerKm}/km
                          </span>
                          <button
                            onClick={() => {
                              setEditingVendorId(v._id);
                              setVendorRateDraft(String(v.cost_per_km || defaultCostPerKm));
                            }}
                            className="text-slate-400 hover:text-indigo-600 p-1 rounded hover:bg-slate-200 transition"
                            title="Edit Transport Rate"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      <button
                        onClick={() => handleDeleteVendor(v._id, v.name)}
                        className="text-red-500 hover:text-red-700 p-1.5 rounded hover:bg-red-50 transition"
                        title="Delete Manufacturer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 flex-1">
            <h3 className="text-lg font-bold mb-3 border-b pb-2">Fleet Management ({fleet.length})</h3>
            <div className="overflow-auto max-h-[280px]">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-slate-500">
                    <th className="p-2.5">Truck ID</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody>
                  {fleet.length === 0 ? (
                    <tr><td colSpan="3" className="p-4 text-center text-slate-500">No trucks registered.</td></tr>
                  ) : (
                    fleet.map(t => {
                      const inTransit = activeShipments.some(s => s.truck_id === t.truck_id && s.delivery_status === 'In Transit');
                      return (
                        <tr key={t._id} className="border-b last:border-0">
                          <td className="p-2.5 font-bold text-slate-800">{t.truck_id}</td>
                          <td className="p-2.5">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${inTransit ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-700'}`}>
                              {inTransit ? 'In Transit 🚚' : 'Idle 🅿️'}
                            </span>
                          </td>
                          <td className="p-2.5 text-right">
                            <button
                              onClick={() => handleDeleteTruck(t._id, t.truck_id)}
                              className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 transition"
                              title="Delete Truck"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Admin;