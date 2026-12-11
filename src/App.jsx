import { useCallback, useEffect, useRef, useState } from "react";
import { BillingView } from "./components/BillingView";
import { InventoryView } from "./components/InventoryView";
import { PricingView } from "./components/PricingView";
import { ProductCatalogView } from "./components/ProductCatalogView";
import { ProductInspectorDrawer } from "./components/ProductInspectorDrawer";
import { TopNav } from "./components/TopNav";
import {
  INITIAL_DRAFT_ITEMS,
  INITIAL_INVOICES,
  INITIAL_PRODUCTS
} from "./data/seedData";
import { triggerFileDownload } from "./utils/export";
const STORAGE_KEYS = {
  products: "folio_products_v1",
  invoices: "folio_invoices_v1",
  draft: "folio_draft_items_v1",
  brand: "folio_brand_v1",
  gst: "folio_gst_v1"
};
const DEFAULT_BRAND = {
  name: "Folio",
  icon: "inventory_2",
  logoImage: ""
};
const DEFAULT_GST = {
  gstNumber: "",
  gstRate: 8
};
function loadFromStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
export default function App() {
  const [activeTab, setActiveTab] = useState("catalog");
  const [products, setProducts] = useState(
    () => loadFromStorage(STORAGE_KEYS.products, INITIAL_PRODUCTS)
  );
  const [invoices, setInvoices] = useState(() => {
    const loaded = loadFromStorage(STORAGE_KEYS.invoices, INITIAL_INVOICES);
    const fallbackTime = (/* @__PURE__ */ new Date()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
    return loaded.map((inv) => {
      if (inv.time) return inv;
      const seedMatch = INITIAL_INVOICES.find((s) => s.id === inv.id);
      return { ...inv, time: seedMatch?.time || fallbackTime };
    });
  });
  const [draftItems, setDraftItems] = useState(
    () => loadFromStorage(STORAGE_KEYS.draft, INITIAL_DRAFT_ITEMS)
  );
  const [brand, setBrand] = useState(
    () => loadFromStorage(STORAGE_KEYS.brand, DEFAULT_BRAND)
  );
  const [gstSettings, setGstSettings] = useState(
    () => loadFromStorage(STORAGE_KEYS.gst, DEFAULT_GST)
  );
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(
    () => loadFromStorage(STORAGE_KEYS.invoices, INITIAL_INVOICES)[0]?.id || "INV-2026-041"
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);
  const toastTimerRef = useRef(null);
  const customerInputRef = useRef(null);
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.products, JSON.stringify(products));
    } catch {
    }
  }, [products]);
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.invoices, JSON.stringify(invoices));
    } catch {
    }
  }, [invoices]);
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.draft, JSON.stringify(draftItems));
    } catch {
    }
  }, [draftItems]);
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.brand, JSON.stringify(brand));
    } catch {
    }
    document.title = `${brand.name || "Folio"} — Product Catalog & Billing`;
  }, [brand]);
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.gst, JSON.stringify(gstSettings));
    } catch {
    }
  }, [gstSettings]);
  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2600);
  }, []);
  const editingProduct = editingProductId === null ? null : products.find((p) => p.id === editingProductId) || null;
  const handleOpenAddProduct = () => {
    setEditingProductId(null);
    setDrawerOpen(true);
  };
  const handleEditProduct = (product) => {
    setEditingProductId(product.id);
    setDrawerOpen(true);
  };
  const handleSaveProduct = (entry, existingId) => {
    if (existingId === null) {
      const newProduct = {
        ...entry,
        id: Date.now()
      };
      setProducts((prev) => [newProduct, ...prev]);
      showToast(`Added "${entry.name}" to catalog`);
    } else {
      setProducts(
        (prev) => prev.map((p) => p.id === existingId ? { ...entry, id: existingId } : p)
      );
      showToast(`Saved "${entry.name}"`);
    }
    setDrawerOpen(false);
    setEditingProductId(null);
  };
  const handleDeleteProduct = (id) => {
    const target = products.find((p) => p.id === id);
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setDrawerOpen(false);
    setEditingProductId(null);
    if (target) {
      showToast(`Removed "${target.name}" from catalog`);
    }
  };
  const handleAdjustStock = (productId, delta) => {
    setProducts(
      (prev) => prev.map((p) => {
        if (p.id !== productId) return p;
        const nextStock = Math.max(0, p.stock + delta);
        let nextStatus = p.status;
        if (p.status !== "Draft") {
          nextStatus = nextStock <= 10 ? "Low Stock" : "Active";
        }
        return { ...p, stock: nextStock, status: nextStatus };
      })
    );
    const target = products.find((p) => p.id === productId);
    if (target) {
      const nextStock = Math.max(0, target.stock + delta);
      showToast(`${target.name} stock updated to ${nextStock}`);
    }
  };
  const handleUpdatePrice = (productId, cost, retail) => {
    setProducts(
      (prev) => prev.map((p) => p.id === productId ? { ...p, cost, retail } : p)
    );
  };
  const handleApplyCollectionAdjustment = (category, pctChange) => {
    const factor = 1 + pctChange / 100;
    setProducts(
      (prev) => prev.map((p) => {
        if (category !== "All" && p.category !== category) return p;
        const nextRetail = Math.max(0, Math.round(p.retail * factor * 100) / 100);
        return { ...p, retail: nextRetail };
      })
    );
    const scopeLabel = category === "All" ? "all collections" : category;
    showToast(
      `Applied ${pctChange > 0 ? `+${pctChange}` : pctChange}% retail adjustment to ${scopeLabel}`
    );
  };
  const handleGenerateInvoice = (customer, phone, discountPct = 0, paymentMethod = "Cash") => {
    const nums = invoices.map((inv) => {
      const match = inv.id.match(/(\d+)$/);
      return match ? parseInt(match[1], 10) : 0;
    }).filter((n) => !Number.isNaN(n));
    const maxNum = nums.length > 0 ? Math.max(...nums) : 41;
    const newId = `INV-2026-${String(maxNum + 1).padStart(3, "0")}`;
    const today = /* @__PURE__ */ new Date();
    const due = new Date(today.getTime() + 14 * 24 * 60 * 60 * 1e3);
    const formatOpts = {
      month: "short",
      day: "2-digit",
      year: "numeric"
    };
    const newInvoice = {
      id: newId,
      customer,
      phone,
      discountPct,
      paymentMethod,
      date: today.toLocaleDateString("en-US", formatOpts),
      time: today.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true }),
      due: due.toLocaleDateString("en-US", formatOpts),
      status: "Pending",
      items: draftItems.map((i) => ({ ...i }))
    };
    setInvoices((prev) => [newInvoice, ...prev]);
    // Deduct billed quantities from inventory stock
    setProducts((prev) => prev.map((p) => {
      const billedQty = draftItems.reduce((sum, item) => {
        const match = item.productId ? item.productId === p.id : item.sku === p.sku && item.name === p.name;
        return match ? sum + item.qty : sum;
      }, 0);
      if (billedQty <= 0) return p;
      const nextStock = Math.max(0, p.stock - billedQty);
      let nextStatus = p.status;
      if (nextStock === 0) nextStatus = "Out of Stock";
      else if (nextStock <= 10) nextStatus = "Low Stock";
      else if (p.status === "Out of Stock" || p.status === "Low Stock") nextStatus = "In Stock";
      return { ...p, stock: nextStock, status: nextStatus };
    }));
    setSelectedInvoiceId(newId);
    showToast(`Generated ${newId} for ${customer}`);
  };
  const handleUpdateInvoice = (invoiceId, customer, phone, discountPct = 0, paymentMethod = "Cash") => {
    const now = /* @__PURE__ */ new Date();
    const editedTime = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
    setInvoices(
      (prev) => prev.map(
        (inv) => inv.id === invoiceId ? {
          ...inv,
          customer,
          phone,
          discountPct,
          paymentMethod,
          items: draftItems.map((i) => ({ ...i })),
          editedAt: now.getTime(),
          editedTime
        } : inv
      )
    );
    setSelectedInvoiceId(invoiceId);
    showToast(`Updated ${invoiceId}`);
  };
  const handleDeleteInvoice = (invoiceId) => {
    setInvoices((prev) => {
      const next = prev.filter((inv) => inv.id !== invoiceId);
      if (selectedInvoiceId === invoiceId) {
        setSelectedInvoiceId(next[0]?.id || null);
      }
      return next;
    });
    showToast(`Deleted ${invoiceId}`);
  };
  const handleToggleInvoiceStatus = (invoiceId) => {
    let nextStatus = "Paid";
    setInvoices(
      (prev) => prev.map((inv) => {
        if (inv.id !== invoiceId) return inv;
        nextStatus = inv.status === "Paid" ? "Pending" : "Paid";
        return { ...inv, status: nextStatus };
      })
    );
    showToast(`${invoiceId} marked as ${nextStatus}`);
  };
  const nextAutoSku = (() => {
    let maxNum = 0;
    for (const p of products) {
      const m = String(p.sku || "").match(/FOL-NEW-(\d+)/i);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    return `FOL-NEW-${String(maxNum + 1).padStart(3, "0")}`;
  })();
  const handleExportBackup = () => {
    const payload = {
      version: 1,
      exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
      products,
      invoices,
      brand,
      gstSettings
    };
    triggerFileDownload("store-backup.json", JSON.stringify(payload, null, 2), "application/json;charset=utf-8;");
    showToast("Downloaded store-backup.json");
  };
  const handleImportBackup = (data) => {
    if (Array.isArray(data?.products)) setProducts(data.products);
    if (Array.isArray(data?.invoices)) {
      setInvoices(data.invoices);
      setSelectedInvoiceId(data.invoices[0]?.id || null);
    }
    if (data?.brand && typeof data.brand === "object") setBrand(data.brand);
    if (data?.gstSettings && typeof data.gstSettings === "object") setGstSettings(data.gstSettings);
    showToast("Restored data from backup");
  };
  const handlePrimaryAction = () => {
    if (activeTab === "billing") {
      customerInputRef.current?.focus();
    } else {
      handleOpenAddProduct();
    }
  };
  return <div className="min-h-screen flex flex-col bg-light-surface">
      <TopNav
    activeTab={activeTab}
    onSelectTab={setActiveTab}
    brand={brand}
    onUpdateBrand={(nextBrand) => {
      setBrand(nextBrand);
      showToast(`Updated brand to "${nextBrand.name}"`);
    }}
    onExportBackup={handleExportBackup}
    onImportBackup={handleImportBackup}
    onPrimaryAction={handlePrimaryAction}
  />

      <main className="flex-1 w-full max-w-7xl mx-auto px-page-margin py-gutter-xl pb-24">
        {activeTab === "catalog" && <ProductCatalogView
    products={products}
    onEditProduct={handleEditProduct}
    onDeleteProduct={handleDeleteProduct}
  />}

        {activeTab === "inventory" && <InventoryView
    products={products}
    onAdjustStock={handleAdjustStock}
    onEditProduct={handleEditProduct}
  />}

        {activeTab === "pricing" && <PricingView
    products={products}
    onUpdatePrice={handleUpdatePrice}
    onApplyCollectionAdjustment={handleApplyCollectionAdjustment}
  />}

        {activeTab === "billing" && <BillingView
    products={products}
    invoices={invoices}
    draftItems={draftItems}
    onChangeDraftItems={setDraftItems}
    onGenerateInvoice={handleGenerateInvoice}
    onUpdateInvoice={handleUpdateInvoice}
    onDeleteInvoice={handleDeleteInvoice}
    onToggleInvoiceStatus={handleToggleInvoiceStatus}
    selectedInvoiceId={selectedInvoiceId}
    onSelectInvoice={setSelectedInvoiceId}
    onShowToast={showToast}
    customerInputRef={customerInputRef}
    brandName={brand.name}
    gstSettings={gstSettings}
    onUpdateGstSettings={(nextGst) => {
      setGstSettings(nextGst);
      showToast("Updated GST settings");
    }}
  />}
      </main>

      <ProductInspectorDrawer
    isOpen={drawerOpen}
    product={editingProduct}
    nextSku={nextAutoSku}
    onClose={() => {
      setDrawerOpen(false);
      setEditingProductId(null);
    }}
    onSave={handleSaveProduct}
    onDelete={handleDeleteProduct}
  />

      {toastMsg && <div
    role="status"
    aria-live="polite"
    className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded bg-light-inverse-surface text-light-inverse-on-surface shadow-lg flex items-center gap-2"
  >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            check_circle
          </span>
          <span className="font-body text-body-md">{toastMsg}</span>
        </div>}
    </div>;
}
