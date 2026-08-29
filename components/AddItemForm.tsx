"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ItemIdBadge from "@/components/ItemIdBadge";

type Subteam = { id: string; name: string };

const NAME_STORAGE_KEY = "inv-sys:editor-name";

export default function AddItemForm({ subteams: initialSubteams }: { subteams: Subteam[] }) {
  const router = useRouter();
  const [subteams, setSubteams] = useState(initialSubteams);
  const [name, setName] = useState("");
  const [subteamId, setSubteamId] = useState(initialSubteams[0]?.id ?? "");
  const [category, setCategory] = useState<"PART" | "TOOL">("PART");
  const [inventoryType, setInventoryType] = useState<"COUNTABLE" | "BULK">("COUNTABLE");
  const [quantity, setQuantity] = useState(0);
  const [lowStockThreshold, setLowStockThreshold] = useState(1);
  const [bulkStatus, setBulkStatus] = useState<"ENOUGH" | "LOW" | "RESTOCK">("ENOUGH");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [updatedBy, setUpdatedBy] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ itemId: string; name: string } | null>(null);

  const [showNewSubteam, setShowNewSubteam] = useState(false);
  const [newSubteamId, setNewSubteamId] = useState("");
  const [newSubteamName, setNewSubteamName] = useState("");
  const [subteamError, setSubteamError] = useState<string | null>(null);

  useEffect(() => {
    // Reading localStorage here (not a lazy useState initializer) is
    // deliberate: this component renders on the server first, where
    // `window` doesn't exist, so a lazy initializer would mismatch the
    // client's first paint for these controlled inputs. Effect syncs
    // from that external system once, after mount.
    const saved = window.localStorage.getItem(NAME_STORAGE_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setUpdatedBy(saved);
  }, []);

  async function addSubteam() {
    setSubteamError(null);
    const res = await fetch("/api/subteams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: newSubteamId, name: newSubteamName }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSubteamError(data.error?.formErrors?.[0] ?? data.error ?? "Couldn't add that subteam");
      return;
    }
    setSubteams((prev) => [...prev, data].sort((a, b) => a.id.localeCompare(b.id)));
    setSubteamId(data.id);
    setShowNewSubteam(false);
    setNewSubteamId("");
    setNewSubteamName("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreated(null);

    if (!subteamId) {
      setError("Add or select a subteam first.");
      return;
    }

    window.localStorage.setItem(NAME_STORAGE_KEY, updatedBy);
    setSubmitting(true);
    try {
      const res = await fetch("/api/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          subteamId,
          category,
          inventoryType,
          quantity: inventoryType === "COUNTABLE" ? quantity : null,
          lowStockThreshold: inventoryType === "COUNTABLE" ? lowStockThreshold : null,
          bulkStatus: inventoryType === "BULK" ? bulkStatus : null,
          location: location || null,
          notes: notes || null,
          updatedBy,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const message =
          data.error?.formErrors?.join(", ") ||
          Object.values(data.error?.fieldErrors ?? {}).flat().join(", ") ||
          data.error ||
          "Couldn't add that item";
        setError(message);
        return;
      }
      setCreated({ itemId: data.itemId, name: data.name });
      setName("");
      setLocation("");
      setNotes("");
      setQuantity(0);
      setLowStockThreshold(1);
      setBulkStatus("ENOUGH");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      {created && (
        <div className="mb-4 flex items-center gap-2 rounded-sm border border-rail-enough/30 bg-rail-enough/[0.06] px-3 py-2 text-sm">
          Added <ItemIdBadge itemId={created.itemId} /> <span>— {created.name}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5 rounded-sm border border-line bg-surface p-5">
        <div>
          <label className="mb-1 block text-xs font-medium text-subtle" htmlFor="name">
            Item name
          </label>
          <input
            id="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. NEO 550 Brushless Motor"
            className="w-full rounded-sm border border-line px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-subtle" htmlFor="subteam">
              Subteam
            </label>
            {subteams.length > 0 ? (
              <select
                id="subteam"
                value={subteamId}
                onChange={(e) => setSubteamId(e.target.value)}
                className="w-full rounded-sm border border-line px-3 py-2 text-sm"
              >
                {subteams.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id} — {s.name}
                  </option>
                ))}
              </select>
            ) : (
              <p className="rounded-sm border border-dashed border-line px-3 py-2 text-xs text-subtle">
                No subteams yet — add one below.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowNewSubteam((v) => !v)}
              className="mt-1 text-xs font-medium text-action hover:underline"
            >
              {showNewSubteam ? "Cancel" : "+ New subteam"}
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-subtle" htmlFor="category">
              Category
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value as "PART" | "TOOL")}
              className="w-full rounded-sm border border-line px-3 py-2 text-sm"
            >
              <option value="PART">Part</option>
              <option value="TOOL">Tool</option>
            </select>
          </div>
        </div>

        {showNewSubteam && (
          <div className="grid grid-cols-[1fr_2fr_auto] items-end gap-2 rounded-sm border border-line bg-base p-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-subtle" htmlFor="new-subteam-id">
                Code
              </label>
              <input
                id="new-subteam-id"
                value={newSubteamId}
                onChange={(e) => setNewSubteamId(e.target.value.toUpperCase())}
                placeholder="MECH"
                maxLength={10}
                className="w-full rounded-sm border border-line px-2 py-1.5 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-subtle" htmlFor="new-subteam-name">
                Name
              </label>
              <input
                id="new-subteam-name"
                value={newSubteamName}
                onChange={(e) => setNewSubteamName(e.target.value)}
                placeholder="Mechanical"
                className="w-full rounded-sm border border-line px-2 py-1.5 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={addSubteam}
              disabled={!newSubteamId || !newSubteamName}
              className="rounded-sm bg-action px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              Add
            </button>
            {subteamError && <p className="col-span-3 text-xs text-rail-restock">{subteamError}</p>}
          </div>
        )}

        <div>
          <span className="mb-1 block text-xs font-medium text-subtle">Tracking type</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setInventoryType("COUNTABLE")}
              className={`rounded-sm border px-3 py-2 text-left text-sm transition-colors ${
                inventoryType === "COUNTABLE" ? "border-action bg-action/[0.06] font-medium" : "border-line"
              }`}
            >
              Countable
              <span className="block text-xs font-normal text-subtle">Track an exact quantity</span>
            </button>
            <button
              type="button"
              onClick={() => setInventoryType("BULK")}
              className={`rounded-sm border px-3 py-2 text-left text-sm transition-colors ${
                inventoryType === "BULK" ? "border-action bg-action/[0.06] font-medium" : "border-line"
              }`}
            >
              Bulk
              <span className="block text-xs font-normal text-subtle">Low / Restock / Enough</span>
            </button>
          </div>
        </div>

        {inventoryType === "COUNTABLE" ? (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-subtle" htmlFor="quantity">
                Quantity on hand
              </label>
              <input
                id="quantity"
                type="number"
                min={0}
                required
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full rounded-sm border border-line px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-subtle" htmlFor="threshold">
                Low stock threshold
              </label>
              <input
                id="threshold"
                type="number"
                min={0}
                required
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(Number(e.target.value))}
                className="w-full rounded-sm border border-line px-3 py-2 text-sm font-mono"
              />
              <p className="mt-1 text-xs text-subtle">Alerts fire once quantity drops to this number or below.</p>
            </div>
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-xs font-medium text-subtle" htmlFor="bulk-status">
              Availability
            </label>
            <select
              id="bulk-status"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as "ENOUGH" | "LOW" | "RESTOCK")}
              className="w-full rounded-sm border border-line px-3 py-2 text-sm"
            >
              <option value="ENOUGH">Enough</option>
              <option value="LOW">Low</option>
              <option value="RESTOCK">Need to restock</option>
            </select>
            <p className="mt-1 text-xs text-subtle">Alerts fire immediately for Low or Restock.</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-subtle" htmlFor="location">
              Location <span className="text-subtle">(optional)</span>
            </label>
            <input
              id="location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Bin 4, Electronics shelf"
              className="w-full rounded-sm border border-line px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-subtle" htmlFor="your-name">
              Your name
            </label>
            <input
              id="your-name"
              required
              value={updatedBy}
              onChange={(e) => setUpdatedBy(e.target.value)}
              placeholder="Who's logging this?"
              className="w-full rounded-sm border border-line px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-subtle" htmlFor="notes">
            Notes <span className="text-subtle">(optional)</span>
          </label>
          <textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            className="w-full rounded-sm border border-line px-3 py-2 text-sm"
          />
        </div>

        {error && <p className="text-sm text-rail-restock">{error}</p>}

        <button
          type="submit"
          disabled={submitting || !subteamId}
          className="w-full rounded-sm bg-action px-4 py-2.5 text-sm font-semibold text-white hover:bg-action-hover disabled:opacity-50"
        >
          {submitting ? "Adding…" : "Add item"}
        </button>
      </form>
    </div>
  );
}
