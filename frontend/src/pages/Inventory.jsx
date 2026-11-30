import React, { useState, useEffect } from 'react';
import { Trash2, MinusCircle, Pencil, Check, X, Sparkles } from 'lucide-react';
import { authFetch } from '../api';

const Inventory = () => {
  const [inventory, setInventory] = useState([]);
  const [deductQty, setDeductQty] = useState({});
  const [editingPriceId, setEditingPriceId] = useState(null);
  const [priceDraft, setPriceDraft] = useState('');
  const [loadingId, setLoadingId] = useState(null);

  // Manual AI Check & Status Banner
  const [aiChecking, setAiChecking] = useState(false);
  const [aiMessage, setAiMessage] = useState('');

  const loadInventory = async () => {
    try {
      const data = await authFetch('/api/inventory');
      if (Array.isArray(data)) setInventory(data);
    } catch (err) {
      console.error('Inventory Fetch Error:', err);
    }
  };

  useEffect(() => {
    loadInventory();
    const interval = setInterval(loadInventory, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleTriggerAiCheck = async () => {
    setAiChecking(true);
    setAiMessage('');
    try {
      const res = await authFetch('/api/ai-action');
      setAiMessage(res.decision || 'AI check completed.');
      loadInventory();
    } catch (err) {
      setAiMessage(`Error: ${err.message}`);
    } finally {
      setAiChecking(false);
    }
  };

  const handleDeduct = async (itemId) => {
    const qty = Number(deductQty[itemId] || 10);
    if (qty <= 0) return;

    setLoadingId(itemId);
    try {
      const res = await authFetch(`/api/inventory/${itemId}/deduct`, {
        method: 'PUT',
        body: JSON.stringify({ quantity: qty }),
      });
      if (res.error) {
        alert(res.error);
      } else {
        setDeductQty((prev) => ({ ...prev, [itemId]: '' }));
        if (res.ai_result?.decision) {
          setAiMessage(res.ai_result.decision);
        }
        loadInventory();
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setLoadingId(null);
    }
  };

  const handleSavePrice = async (itemId) => {
    const newPrice = Number(priceDraft);
    if (isNaN(newPrice) || newPrice < 0) {
      alert('Valid positive price enter karo.');
      return;
    }

    setLoadingId(itemId);
    try {
      const res = await authFetch(`/api/inventory/${itemId}/price`, {
        method: 'PUT',
        body: JSON.stringify({ unit_cost: newPrice }),
      });
      if (res.error) {
        alert(res.error);
      } else {
        setEditingPriceId(null);
        setPriceDraft('');
        loadInventory();
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setLoadingId(null);
    }
  };

  const handleDelete = async (itemId, name) => {
    if (!window.confirm(`Delete '${name}' from inventory?`)) return;
    try {
      await authFetch(`/api/inventory/${itemId}`, { method: 'DELETE' });
      loadInventory();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* HEADER WITH TRIGGER AI CHECK NOW BUTTON */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">Inventory Manager</h1>
          <p className="text-sm text-slate-500 mt-1">
            Deduct stock to trigger Event-Driven AI restocking, or update supplier unit prices anytime.
          </p>
        </div>
        <button
          onClick={handleTriggerAiCheck}
          disabled={aiChecking}
          className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-sm px-5 py-2.5 rounded-xl shadow-md transition"
        >
          <Sparkles className={`w-4 h-4 ${aiChecking ? 'animate-spin' : ''}`} />
          {aiChecking ? 'Running AI Scan...' : 'Trigger AI Check Now'}
        </button>
      </div>

      {/* LIVE AI DECISION BANNER */}
      {aiMessage && (
        <div className="bg-indigo-50 border border-indigo-200 text-indigo-900 px-4 py-3 rounded-xl flex items-center justify-between gap-3 text-sm font-medium">
          <span>🤖 <b>AI Status:</b> {aiMessage}</span>
          <button
            onClick={() => setAiMessage('')}
            className="text-indigo-500 hover:text-indigo-800 p-1"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 px-5 py-3.5">
          <h3 className="font-bold text-white text-sm">Warehouse Stock ({inventory.length} Products)</h3>
        </div>

        <div className="p-4 overflow-x-auto">
          {inventory.length === 0 ? (
            <p className="text-sm text-slate-500 italic text-center py-6">
              No products in inventory yet. Add products from Admin Panel.
            </p>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-slate-200 text-slate-600">
                  <th className="p-3">Product</th>
                  <th className="p-3">Vendor</th>
                  <th className="p-3">Unit Price (₹)</th>
                  <th className="p-3">Stock / Max</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Deduct Stock</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {inventory.map((item) => {
                  const isEditing = editingPriceId === item._id;
                  return (
                    <tr key={item._id} className="border-b hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-800">{item.name}</td>
                      <td className="p-3 text-indigo-600 font-medium">{item.vendor || 'Unknown'}</td>

                      {/* INLINE EDITABLE UNIT PRICE */}
                      <td className="p-3 font-mono text-xs">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              value={priceDraft}
                              onChange={(e) => setPriceDraft(e.target.value)}
                              className="w-24 px-2 py-1 border border-indigo-400 rounded text-xs font-mono"
                              autoFocus
                            />
                            <button
                              onClick={() => handleSavePrice(item._id)}
                              disabled={loadingId === item._id}
                              className="p-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded"
                              title="Save Price"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setEditingPriceId(null)}
                              className="p-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-800">
                              ₹{(Number(item.unit_cost) || 0).toLocaleString('en-IN')}
                            </span>
                            <button
                              onClick={() => {
                                setEditingPriceId(item._id);
                                setPriceDraft(String(item.unit_cost ?? 0));
                              }}
                              className="text-slate-400 hover:text-indigo-600 transition"
                              title="Edit Unit Price"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="p-3 font-mono text-xs">
                        {item.stock} / {item.max_capacity}
                        <span className="text-slate-400 ml-1">(Min: {item.min_threshold})</span>
                      </td>

                      <td className="p-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            item.status === 'Low Stock'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>

                      <td className="p-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="1"
                            placeholder="10"
                            value={deductQty[item._id] ?? ''}
                            onChange={(e) =>
                              setDeductQty((prev) => ({ ...prev, [item._id]: e.target.value }))
                            }
                            className="w-16 px-2 py-1 border border-slate-300 rounded text-xs font-mono"
                          />
                          <button
                            onClick={() => handleDeduct(item._id)}
                            disabled={loadingId === item._id}
                            className="inline-flex items-center gap-1 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white text-xs font-bold px-2.5 py-1.5 rounded-lg transition"
                          >
                            <MinusCircle className="w-3.5 h-3.5" /> Deduct
                          </button>
                        </div>
                      </td>

                      <td className="p-3">
                        <button
                          onClick={() => handleDelete(item._id, item.name)}
                          className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50 transition"
                          title="Delete Product"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

export default Inventory;