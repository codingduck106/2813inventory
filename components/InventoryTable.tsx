"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ItemDTO } from "@/lib/types";
import ItemIdBadge from "@/components/ItemIdBadge";
import { StatusRail, stockLevelOf } from "@/components/StockStatus";

type Subteam = { id: string; name: string };

type SaveState = "idle" | "saving" | "saved" | "error";

const NAME_STORAGE_KEY = "inv-sys:editor-name";

export default function InventoryTable({
  initialItems,
  subteams,
}: {
  initialItems: ItemDTO[];
  subteams: Subteam[];
}) {
  const [items, setItems] = useState<ItemDTO[]>(initialItems);
  const [editorName, setEditorName] = useState("");
  const [filters, setFilters] = useState({
    subteamId: "",
    inventoryType: "",
    category: "",
    search: "",
    lowStockOnly: false,
  });
  const [saveStates, setSaveStates] = useState<Record<string, SaveState>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importSummary, setImportSummary] = useState<string | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // See AddItemForm.tsx for why this stays an effect rather than a lazy
    // useState initializer (avoids an SSR/client hydration mismatch).
    const saved = window.localStorage.getItem(NAME_STORAGE_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setEditorName(saved);
  }, []);

  function persistName(name: string) {
    setEditorName(name);
    window.localStorage.setItem(NAME_STORAGE_KEY, name);
  }

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (filters.subteamId && item.subteamId !== filters.subteamId) return false;
      if (filters.inventoryType && item.inventoryType !== filters.inventoryType) return false;
      if (filters.category && item.category !== filters.category) return false;
      if (filters.lowStockOnly && stockLevelOf(item) === "enough") return false;
      if (filters.search) {
        const q = filters.search.toLowerCase();
        const haystack = `${item.itemId} ${item.name} ${item.location ?? ""} ${item.notes ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [items, filters]);

  function setRowSaveState(itemId: string, state: SaveState) {
    setSaveStates((prev) => ({ ...prev, [itemId]: state }));
    if (state === "saved") {
      window.setTimeout(() => {
        setSaveStates((prev) => (prev[itemId] === "saved" ? { ...prev, [itemId]: "idle" } : prev));
      }, 1600);
    }
  }

  async function patchItem(itemId: string, patch: Record<string, unknown>) {
    if (!editorName.trim()) {
      alert('Enter your name in "Editing as" at the top before making changes — every edit is logged.');
      return;
    }
    setRowSaveState(itemId, "saving");
    try {
      const res = await fetch(`/api/items/${encodeURIComponent(itemId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...patch, updatedBy: editorName.trim() }),
      });
      if (!res.ok) throw new Error(await res.text());
      const updated: ItemDTO = await res.json();
      setItems((prev) => prev.map((it) => (it.itemId === itemId ? updated : it)));
      setRowSaveState(itemId, "saved");
    } catch (err) {
      console.error(err);
      setRowSaveState(itemId, "error");
    }
  }

  function debouncedPatch(itemId: string, field: string, patch: Record<string, unknown>) {
    const key = `${itemId}:${field}`;
    if (timers.current[key]) clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => patchItem(itemId, patch), 500);
  }

  function updateLocal(itemId: string, patch: Partial<ItemDTO>) {
    setItems((prev) => prev.map((it) => (it.itemId === itemId ? { ...it, ...patch } : it)));
  }

  async function deleteItem(item: ItemDTO) {
    if (!editorName.trim()) {
      alert('Enter your name in "Editing as" at the top before deleting — every change is logged.');
      return;
    }
    if (!confirm(`Delete ${item.itemId} — ${item.name}? This can't be undone.`)) return;
    const res = await fetch(`/api/items/${encodeURIComponent(item.itemId)}?updatedBy=${encodeURIComponent(editorName.trim())}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setItems((prev) => prev.filter((it) => it.itemId !== item.itemId));
    } else {
      alert("Couldn't delete that item — try refreshing.");
    }
  }

  async function refresh() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/items");
      if (res.ok) setItems(await res.json());
    } finally {
      setRefreshing(false);
    }
  }

  async function importCsv(file: File) {
    if (!editorName.trim()) {
      alert('Enter your name in "Editing as" before importing — every change is logged.');
      return;
    }
    setImportBusy(true);
    setImportSummary(null);
    try {
      const csv = await file.text();
      const res = await fetch("/api/items/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv, updatedBy: editorName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImportSummary(`Import failed: ${data.error ?? "unknown error"}`);
      } else {
        const updated = data.results.filter((r: { status: string }) => r.status === "updated").length;
        const skipped = data.results.length - updated;
        setImportSummary(`Imported: ${updated} row${updated === 1 ? "" : "s"} updated, ${skipped} skipped/errored.`);
        await refresh();
      }
    } catch (err) {
      setImportSummary(`Import failed: ${(err as Error).message}`);
    } finally {
      setImportBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-3 rounded-sm border border-line bg-surface p-3">
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-subtle" htmlFor="editor-name">
            Editing as
          </label>
          <input
            id="editor-name"
            value={editorName}
            onChange={(e) => persistName(e.target.value)}
            placeholder="Your name"
            className="w-36 rounded-sm border border-line bg-base px-2 py-1 text-sm"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-subtle" htmlFor="filter-search">
            Search
          </label>
          <input
            id="filter-search"
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            placeholder="name, ID, location, notes..."
            className="w-44 rounded-sm border border-line bg-base px-2 py-1 text-sm"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-subtle" htmlFor="filter-subteam">
            Subteam
          </label>
          <select
            id="filter-subteam"
            value={filters.subteamId}
            onChange={(e) => setFilters((f) => ({ ...f, subteamId: e.target.value }))}
            className="rounded-sm border border-line bg-base px-2 py-1 text-sm"
          >
            <option value="">All</option>
            {subteams.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-subtle" htmlFor="filter-type">
            Type
          </label>
          <select
            id="filter-type"
            value={filters.inventoryType}
            onChange={(e) => setFilters((f) => ({ ...f, inventoryType: e.target.value }))}
            className="rounded-sm border border-line bg-base px-2 py-1 text-sm"
          >
            <option value="">All</option>
            <option value="COUNTABLE">Countable</option>
            <option value="BULK">Bulk</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-subtle" htmlFor="filter-category">
            Category
          </label>
          <select
            id="filter-category"
            value={filters.category}
            onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
            className="rounded-sm border border-line bg-base px-2 py-1 text-sm"
          >
            <option value="">All</option>
            <option value="PART">Part</option>
            <option value="TOOL">Tool</option>
          </select>
        </div>

        <label className="flex items-center gap-1.5 pb-1.5 text-sm">
          <input
            type="checkbox"
            checked={filters.lowStockOnly}
            onChange={(e) => setFilters((f) => ({ ...f, lowStockOnly: e.target.checked }))}
          />
          Needs attention only
        </label>

        <div className="ml-auto flex gap-2 pb-0.5">
          <button
            onClick={refresh}
            disabled={refreshing}
            className="rounded-sm border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:bg-base disabled:opacity-50"
          >
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
          {/* Plain <a>, not next/link: this targets an API route that returns
              a file download, not a navigable page. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/api/items/csv"
            className="inline-flex items-center rounded-sm border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:bg-base"
          >
            Export CSV
          </a>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={importBusy}
            className="rounded-sm bg-action px-3 py-1.5 text-sm font-medium text-white hover:bg-action-hover disabled:opacity-50"
          >
            {importBusy ? "Importing…" : "Import CSV"}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) importCsv(file);
            }}
          />
        </div>
      </div>

      {importSummary && (
        <p className="mb-3 rounded-sm border border-line bg-surface px-3 py-2 text-sm text-ink">{importSummary}</p>
      )}

      <div className="overflow-x-auto rounded-sm border border-line bg-surface">
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-line bg-base text-left text-xs font-semibold uppercase tracking-wide text-subtle">
              <th className="px-3 py-2">Item</th>
              <th className="px-3 py-2">Subteam</th>
              <th className="px-3 py-2">Availability</th>
              <th className="px-3 py-2">Threshold</th>
              <th className="px-3 py-2">Location</th>
              <th className="px-3 py-2">Last updated</th>
              <th className="px-3 py-2">By</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => {
              const level = stockLevelOf(item);
              const saveState = saveStates[item.itemId] ?? "idle";
              return (
                <tr key={item.itemId} className="border-b border-line last:border-0 hover:bg-base/60">
                  <td className="px-3 py-2 align-top">
                    <div className="flex items-stretch gap-2">
                      <StatusRail level={level} />
                      <div>
                        <ItemIdBadge itemId={item.itemId} />
                        <input
                          defaultValue={item.name}
                          onChange={(e) => {
                            updateLocal(item.itemId, { name: e.target.value });
                            debouncedPatch(item.itemId, "name", { name: e.target.value });
                          }}
                          className="mt-1 block w-40 rounded-sm border border-transparent bg-transparent px-1 py-0.5 text-sm font-medium hover:border-line focus:border-action focus:bg-surface"
                        />
                        <span className="ml-1 text-[10px] uppercase tracking-wide text-subtle">
                          {item.category === "PART" ? "Part" : "Tool"}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2 align-top">
                    <select
                      defaultValue={item.subteamId}
                      onChange={(e) => {
                        updateLocal(item.itemId, { subteamId: e.target.value });
                        patchItem(item.itemId, { subteamId: e.target.value });
                      }}
                      className="rounded-sm border border-transparent bg-transparent px-1 py-0.5 text-sm hover:border-line focus:border-action focus:bg-surface"
                    >
                      {subteams.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.id}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2 align-top">
                    {item.inventoryType === "COUNTABLE" ? (
                      <input
                        type="number"
                        min={0}
                        defaultValue={item.quantity ?? 0}
                        onChange={(e) => {
                          const quantity = Number(e.target.value);
                          updateLocal(item.itemId, { quantity });
                          debouncedPatch(item.itemId, "quantity", { quantity });
                        }}
                        className="w-20 rounded-sm border border-transparent bg-transparent px-1 py-0.5 text-sm font-mono hover:border-line focus:border-action focus:bg-surface"
                      />
                    ) : (
                      <select
                        defaultValue={item.bulkStatus ?? "ENOUGH"}
                        onChange={(e) => {
                          const bulkStatus = e.target.value as ItemDTO["bulkStatus"];
                          updateLocal(item.itemId, { bulkStatus });
                          patchItem(item.itemId, { bulkStatus });
                        }}
                        className="rounded-sm border border-transparent bg-transparent px-1 py-0.5 text-sm hover:border-line focus:border-action focus:bg-surface"
                      >
                        <option value="ENOUGH">Enough</option>
                        <option value="LOW">Low</option>
                        <option value="RESTOCK">Restock</option>
                      </select>
                    )}
                  </td>
                  <td className="px-3 py-2 align-top font-mono text-xs text-subtle">
                    {item.inventoryType === "COUNTABLE" ? (
                      <input
                        type="number"
                        min={0}
                        defaultValue={item.lowStockThreshold ?? 0}
                        onChange={(e) => {
                          const lowStockThreshold = Number(e.target.value);
                          updateLocal(item.itemId, { lowStockThreshold });
                          debouncedPatch(item.itemId, "lowStockThreshold", { lowStockThreshold });
                        }}
                        className="w-16 rounded-sm border border-transparent bg-transparent px-1 py-0.5 font-mono hover:border-line focus:border-action focus:bg-surface"
                      />
                    ) : (
                      <span>—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 align-top">
                    <input
                      defaultValue={item.location ?? ""}
                      placeholder="—"
                      onChange={(e) => {
                        updateLocal(item.itemId, { location: e.target.value });
                        debouncedPatch(item.itemId, "location", { location: e.target.value });
                      }}
                      className="w-28 rounded-sm border border-transparent bg-transparent px-1 py-0.5 text-sm hover:border-line focus:border-action focus:bg-surface"
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 align-top text-xs text-subtle">
                    {new Date(item.lastUpdated).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 align-top text-xs text-subtle">{item.lastUpdatedBy}</td>
                  <td className="px-3 py-2 align-top text-right">
                    <div className="flex items-center justify-end gap-2">
                      <SaveIndicator state={saveState} />
                      <button
                        onClick={() => deleteItem(item)}
                        className="text-xs font-medium text-rail-restock hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-sm text-subtle">
                  {items.length === 0
                    ? "No items yet — add your first one from the Add Item page."
                    : "No items match these filters."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-subtle">
        {filtered.length} of {items.length} items · edits save automatically a moment after you stop typing
      </p>
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "saving") return <span className="text-xs text-subtle">Saving…</span>;
  if (state === "saved") return <span className="text-xs text-rail-enough">Saved</span>;
  if (state === "error") return <span className="text-xs text-rail-restock">Error</span>;
  return null;
}
