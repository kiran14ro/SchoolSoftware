import { apiError } from '../utils/apiError';
import { useEffect, useState } from 'react';
import api from '../api/client';
import { inventoryApi } from '../api';
import type { InventoryCategory, Product, StockMovement, Purchase, PaginatedResponse } from '../types';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import toast from 'react-hot-toast';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, TabCards, Panel, SectionTitle,
  Th, Tr, LoadingState, EmptyState, StatusPill, Badge, Money, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, GroupLabel,
} from '../components/CuteUI';

type Tab = 'categories' | 'products' | 'stockMovements' | 'purchases';
const TABS: { key: Tab; label: string; emoji: string; desc: string }[] = [
  { key: 'categories', label: 'Categories', emoji: '🏷️', desc: 'Manage product categories' },
  { key: 'products', label: 'Products', emoji: '📦', desc: 'Stock items & SKUs' },
  { key: 'stockMovements', label: 'Stock Movements', emoji: '🔄', desc: 'Track IN/OUT movements' },
  { key: 'purchases', label: 'Purchases', emoji: '🛒', desc: 'Procurement records' },
];

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

const EMPTY_CATEGORY = { name: '', description: '' };
const EMPTY_PRODUCT = { name: '', sku: '', category: 0, unit: '', purchase_price: 0, selling_price: 0, current_stock: 0, min_stock_level: 0, barcode: '', description: '', is_active: true };
const EMPTY_MOVEMENT = { product: 0, movement_type: 'IN', quantity: 0, unit_price: 0, reference_no: '', remarks: '' };
const EMPTY_PURCHASE = { product: 0, quantity: 0, unit_price: 0, supplier: '', invoice_no: '', purchase_date: '', remarks: '' };

export default function InventoryPage() {
  const [tab, setTab] = useState<Tab>('categories');

  const [categories, setCategories] = useState<InventoryCategory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({});

  const [toastMsg, setToastMsg] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<{ id: number; name: string } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ message, type });
    setTimeout(() => setToastMsg(null), 3000);
  };

  const fetchCategories = () => inventoryApi.categories.list().then(r => setCategories(r.data.results || [])).catch(() => {});
  const fetchProducts = () => inventoryApi.products.list().then(r => setProducts(r.data.results || [])).catch(() => {});
  const fetchMovements = () => inventoryApi.stockMovements().then(r => setMovements(r.data.results || [])).catch(() => {});
  const fetchPurchases = () => inventoryApi.purchases.list().then(r => setPurchases(r.data.results || [])).catch(() => {});

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchCategories(), fetchProducts(), fetchMovements(), fetchPurchases()]).finally(() => setLoading(false));
  }, []);

  const openCreate = () => {
    setEditing(null);
    if (tab === 'categories') setForm({ ...EMPTY_CATEGORY });
    else if (tab === 'products') setForm({ ...EMPTY_PRODUCT });
    else if (tab === 'stockMovements') setForm({ ...EMPTY_MOVEMENT });
    else setForm({ ...EMPTY_PURCHASE });
    setShowModal(true);
  };

  const openEdit = (item: any) => {
    setEditing(item);
    if (tab === 'categories') setForm({ name: item.name, description: item.description });
    else if (tab === 'products') setForm({ ...item });
    else if (tab === 'stockMovements') setForm({ product: item.product, movement_type: item.movement_type, quantity: item.quantity, unit_price: item.unit_price, reference_no: item.reference_no || '', remarks: item.remarks || '' });
    else setForm({ product: item.product, quantity: item.quantity, unit_price: item.unit_price, supplier: item.supplier || '', invoice_no: item.invoice_no || '', purchase_date: item.purchase_date || '', remarks: item.remarks || '' });
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (tab === 'categories' && !form.name) { toast.error('Name is required'); return; }
    if (tab === 'products' && !form.name) { toast.error('Name is required'); return; }
    if (tab === 'products' && !form.category) { toast.error('Category is required'); return; }
    if (tab === 'stockMovements' && !form.product) { toast.error('Product is required'); return; }
    if (tab === 'stockMovements' && !form.movement_type) { toast.error('Movement type is required'); return; }
    if (tab === 'stockMovements' && form.quantity <= 0) { toast.error('Quantity must be greater than 0'); return; }
    if (tab === 'purchases' && !form.supplier) { toast.error('Supplier is required'); return; }
    if (tab === 'purchases' && !form.purchase_date) { toast.error('Date is required'); return; }
    try {
      if (tab === 'categories') {
        if (editing) await inventoryApi.categories.update(editing.id, form);
        else await inventoryApi.categories.create(form);
        await fetchCategories();
        showToast(`Category ${editing ? 'updated' : 'created' }!`);
      } else if (tab === 'products') {
        if (editing) await inventoryApi.products.update(editing.id, form);
        else await inventoryApi.products.create(form);
        await fetchProducts();
        showToast(`Product ${editing ? 'updated' : 'created' }!`);
      } else if (tab === 'stockMovements') {
        await api.post('/inventory/stock-movements/', form);
        await fetchMovements();
        showToast('Stock movement recorded!');
      } else {
        if (editing) await inventoryApi.purchases.update(editing.id, form);
        else await inventoryApi.purchases.create(form);
        await fetchPurchases();
        showToast(`Purchase ${editing ? 'updated' : 'created' }!`);
      }
      setShowModal(false);
    } catch (err: any) {
      showToast(apiError(err, 'Error saving'), 'error');
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      if (tab === 'categories') { await inventoryApi.categories.delete(confirmDelete.id); await fetchCategories(); }
      else if (tab === 'products') { await inventoryApi.products.delete(confirmDelete.id); await fetchProducts(); }
      else if (tab === 'purchases') { await inventoryApi.purchases.delete(confirmDelete.id); await fetchPurchases(); }
      showToast('Deleted!');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error deleting', 'error'); }
    setConfirmDelete(null);
  };

  const setField = (key: string, val: any) => setForm((f: any) => ({ ...f, [key]: val }));

  const renderTable = () => {
    if (loading) return <LoadingState theme={theme} label="Loading inventory…" />;

    const emptyState = (title: string) => (
      <EmptyState theme={theme} emoji="📦" title={title}
        hint="Create your first item to get started."
        actionLabel={`Add ${tab === 'categories' ? 'Category' : tab === 'products' ? 'Product' : tab === 'stockMovements' ? 'Movement' : 'Purchase' }`}
        onAction={openCreate} />
    );

    if (tab === 'categories') {
      if (!categories.length) return emptyState('No categories found');
      return (
        <div className="overflow-x-auto">
          <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Inventory</caption>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <Th className="w-12">#</Th>
                <Th>Name</Th>
                <Th>Description</Th>
                <Th align="right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c, idx) => (
                <Tr key={c.id} theme={theme}>
                  <td className="px-3 py-2.5 text-xs text-slate-400">{idx + 1}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">🏷️</span>
                      <span className="font-bold text-slate-700 truncate">{c.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-500 max-w-[280px] truncate">{c.description || '-' }</td>
                  <td className="px-3 py-2.5">
                    <RowActions onEdit={() => openEdit(c)} onDelete={() => setConfirmDelete({ id: c.id, name: c.name })} />
                  </td>
                </Tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (tab === 'products') {
      if (!products.length) return emptyState('No products found');
      return (
        <div className="overflow-x-auto">
          <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Inventory</caption>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <Th>SKU</Th>
                <Th>Name</Th>
                <Th>Category</Th>
                <Th align="right">Purchase</Th>
                <Th align="right">Selling</Th>
                <Th>Stock</Th>
                <Th>Status</Th>
                <Th align="right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {products.map(p => {
                const lowStock = p.current_stock <= p.min_stock_level;
                return (
                  <Tr key={p.id} theme={theme}>
                    <td className="px-3 py-2.5 font-mono text-xs text-sky-600 font-semibold">{p.sku || '—'}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center text-sm shrink-0">📦</span>
                        <span className="font-bold text-slate-700 truncate">{p.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><Badge tone="sky">{p.category_name || '-' }</Badge></td>
                    <td className="px-3 py-2.5 text-right"><Money value={p.purchase_price} tone="slate" /></td>
                    <td className="px-3 py-2.5 text-right"><Money value={p.selling_price} tone="emerald" strong /></td>
                    <td className="px-3 py-2.5">
                      <span className={`font-mono text-xs font-bold ${lowStock ? 'text-rose-600' : 'text-slate-700'}`}>{p.current_stock}</span>
                      {lowStock && <Badge tone="rose">⚠️ Low</Badge>}
                    </td>
                    <td className="px-3 py-2.5"><StatusPill active={p.is_active} /></td>
                    <td className="px-3 py-2.5">
                      <RowActions onEdit={() => openEdit(p)} onDelete={() => setConfirmDelete({ id: p.id, name: p.name })} />
                    </td>
                  </Tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    }

    if (tab === 'stockMovements') {
      if (!movements.length) return emptyState('No movements found');
      return (
        <div className="overflow-x-auto">
          <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Inventory</caption>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <Th>Date</Th>
                <Th>Product</Th>
                <Th>Type</Th>
                <Th align="right">Qty</Th>
                <Th>Ref No</Th>
                <Th align="right">Total</Th>
                <Th>Remarks</Th>
                <Th align="right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {movements.map(m => (
                <Tr key={m.id} theme={theme}>
                  <td className="px-3 py-2.5 text-xs text-slate-600 font-mono whitespace-nowrap">{m.created_at?.slice(0, 10)}</td>
                  <td className="px-3 py-2.5 font-semibold text-slate-700">{m.product_name || '-' }</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={m.movement_type === 'IN' ? 'emerald' : m.movement_type === 'OUT' ? 'rose' : 'amber'}>
                      {m.movement_type === 'IN' ? '📥' : m.movement_type === 'OUT' ? '📤' : '⚖️'} {m.movement_type}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs font-bold">{m.quantity}</td>
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-500">{m.reference_no || '-' }</td>
                  <td className="px-3 py-2.5 text-right"><Money value={m.total_amount} tone="slate" strong /></td>
                  <td className="px-3 py-2.5 text-xs text-slate-500 max-w-[180px] truncate">{m.remarks || '-' }</td>
                  <td className="px-3 py-2.5">
                    <RowActions onEdit={() => openEdit(m)} />
                  </td>
                </Tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (tab === 'purchases') {
      if (!purchases.length) return emptyState('No purchases found');
      return (
        <div className="overflow-x-auto">
          <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Inventory</caption>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <Th>Date</Th>
                <Th>Product</Th>
                <Th align="right">Qty</Th>
                <Th align="right">Unit Price</Th>
                <Th align="right">Total</Th>
                <Th>Supplier</Th>
                <Th>Invoice</Th>
                <Th align="right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {purchases.map(p => (
                <Tr key={p.id} theme={theme}>
                  <td className="px-3 py-2.5 text-xs text-slate-600 font-mono whitespace-nowrap">{p.purchase_date?.slice(0, 10)}</td>
                  <td className="px-3 py-2.5 font-semibold text-slate-700">{p.product_name || '-' }</td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs font-bold">{p.quantity}</td>
                  <td className="px-3 py-2.5 text-right"><Money value={p.unit_price} tone="slate" /></td>
                  <td className="px-3 py-2.5 text-right"><Money value={p.total_amount} tone="emerald" strong /></td>
                  <td className="px-3 py-2.5 text-xs text-slate-600">{p.supplier || '-' }</td>
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-500">{p.invoice_no || '-' }</td>
                  <td className="px-3 py-2.5">
                    <RowActions onEdit={() => openEdit(p)} onDelete={() => setConfirmDelete({ id: p.id, name: p.invoice_no || `#${p.id}` })} />
                  </td>
                </Tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
  };

  const renderForm = () => {
    if (tab === 'categories') return (
      <div className={SOFT_CARD}>
        <GroupLabel emoji="🏷️">Category Details</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
          <Field label="Name" required>
            <input className={inp} value={form.name || ''} onChange={e => setField('name', e.target.value)} />
          </Field>
          <Field label="Description">
            <input className={inp} value={form.description || ''} onChange={e => setField('description', e.target.value)} />
          </Field>
        </div>
      </div>
    );
    if (tab === 'products') return (
      <div className="space-y-3.5">
        <div className={SOFT_CARD}>
          <GroupLabel emoji="📦">Product Basics</GroupLabel>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
            <Field label="Name" required>
              <input className={inp} value={form.name || ''} onChange={e => setField('name', e.target.value)} />
            </Field>
            <Field label="SKU">
              <input className={inp} value={form.sku || ''} onChange={e => setField('sku', e.target.value)} />
            </Field>
            <Field label="Category" required>
              <SearchableSelect className={inp} value={form.category || 0} onChange={val => setField('category', Number(val))} options={[{ value: 0, label: 'Select' }, ...categories.map(c => ({ value: c.id, label: c.name }))]} />
            </Field>
          </div>
          <div className="mt-3">
            <Field label="Description">
              <input className={inp} value={form.description || ''} onChange={e => setField('description', e.target.value)} />
            </Field>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-teal-50/50 border border-emerald-100">
          <GroupLabel emoji="💰">Pricing &amp; Stock</GroupLabel>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
            <Field label="Unit">
              <input className={inp} value={form.unit || ''} onChange={e => setField('unit', e.target.value)} placeholder="pcs, kg…" />
            </Field>
            <Field label="Purchase Price">
              <input type="number" className={inp} value={form.purchase_price || 0} onChange={e => setField('purchase_price', Number(e.target.value))} />
            </Field>
            <Field label="Selling Price">
              <input type="number" className={inp} value={form.selling_price || 0} onChange={e => setField('selling_price', Number(e.target.value))} />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
            <Field label="Current Stock">
              <input type="number" className={inp} value={form.current_stock || 0} onChange={e => setField('current_stock', Number(e.target.value))} />
            </Field>
            <Field label="Min Stock Level">
              <input type="number" className={inp} value={form.min_stock_level || 0} onChange={e => setField('min_stock_level', Number(e.target.value))} />
            </Field>
            <Field label="Barcode">
              <input className={inp} value={form.barcode || ''} onChange={e => setField('barcode', e.target.value)} />
            </Field>
          </div>
        </div>

        <ToggleRow checked={!!form.is_active} onChange={v => setField('is_active', v)}
          title="💚 Active product" sub="Shows up in the product list" />
      </div>
    );
    if (tab === 'stockMovements') return (
      <div className={SOFT_CARD}>
        <GroupLabel emoji="🔄">Stock Movement</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
          <Field label="Product" required>
            <SearchableSelect className={inp} value={form.product || 0} onChange={val => setField('product', Number(val))} options={[{ value: 0, label: 'Select' }, ...products.map(p => ({ value: p.id, label: `${p.name} (${p.sku})` }))]} />
          </Field>
          <Field label="Movement Type" required>
            <SearchableSelect className={inp} value={form.movement_type || 'IN' } onChange={val => setField('movement_type', val)} options={[{ value: 'IN', label: '📥 IN' }, { value: 'OUT', label: '📤 OUT' }, { value: 'ADJUSTMENT', label: '⚖️ ADJUSTMENT' }]} />
          </Field>
          <Field label="Quantity" required>
            <input type="number" className={inp} value={form.quantity || 0} onChange={e => setField('quantity', Number(e.target.value))} />
          </Field>
          <Field label="Unit Price">
            <input type="number" className={inp} value={form.unit_price || 0} onChange={e => setField('unit_price', Number(e.target.value))} />
          </Field>
          <Field label="Reference No">
            <input className={inp} value={form.reference_no || ''} onChange={e => setField('reference_no', e.target.value)} />
          </Field>
          <Field label="Remarks">
            <input className={inp} value={form.remarks || ''} onChange={e => setField('remarks', e.target.value)} />
          </Field>
        </div>
      </div>
    );
    if (tab === 'purchases') return (
      <div className="space-y-3.5">
        <div className={SOFT_CARD}>
          <GroupLabel emoji="🛒">Purchase Details</GroupLabel>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
            <Field label="Product">
              <SearchableSelect className={inp} value={form.product || 0} onChange={val => setField('product', Number(val))} options={[{ value: 0, label: 'Select' }, ...products.map(p => ({ value: p.id, label: `${p.name} (${p.sku})` }))]} />
            </Field>
            <Field label="Quantity">
              <input type="number" className={inp} value={form.quantity || 0} onChange={e => setField('quantity', Number(e.target.value))} />
            </Field>
            <Field label="Unit Price">
              <input type="number" className={inp} value={form.unit_price || 0} onChange={e => setField('unit_price', Number(e.target.value))} />
            </Field>
            <Field label="Supplier" required>
              <input className={inp} value={form.supplier || ''} onChange={e => setField('supplier', e.target.value)} />
            </Field>
            <Field label="Invoice No">
              <input className={inp} value={form.invoice_no || ''} onChange={e => setField('invoice_no', e.target.value)} />
            </Field>
            <div className="relative z-50">
              <NepaliDateField label="Purchase Date" required value={form.purchase_date || ''} onChange={v => setField('purchase_date', v)} />
            </div>
          </div>
        </div>
        <div className={SOFT_CARD}>
          <Field label="Remarks">
            <input className={inp} value={form.remarks || ''} onChange={e => setField('remarks', e.target.value)} />
          </Field>
        </div>
      </div>
    );
  };

  const tabLabel = tab === 'categories' ? 'Category' : tab === 'products' ? 'Product' : tab === 'stockMovements' ? 'Stock Movement' : 'Purchase';
  const modalEmoji = tab === 'categories' ? '🏷️' : tab === 'products' ? '📦' : tab === 'stockMovements' ? '🔄' : '🛒';

  const lowStockCount = products.filter(p => p.current_stock <= p.min_stock_level).length;
  const totalStockValue = products.reduce((s, p) => s + Number(p.current_stock || 0) * Number(p.purchase_price || 0), 0);

  const tabCounts: Record<Tab, number> = {
    categories: categories.length,
    products: products.length,
    stockMovements: movements.length,
    purchases: purchases.length,
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="📦" title="Inventory"
        subtitle="Manage stock items, categories and inventory movements — tidy shelves, happy school 💙"
        decor={['📦', '✨', '💫']}
        badge={{ emoji: '📦', value: loading ? '—' : products.length, label: 'Products' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="🏷️" label="Categories" value={loading ? '—' : categories.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="📦" label="Products" value={loading ? '—' : products.length} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="🔄" label="Movements" value={loading ? '—' : movements.length} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="🛒" label="Purchases" value={loading ? '—' : purchases.length} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="⚠️" label="Low Stock" value={loading ? '—' : lowStockCount} tint="bg-rose-400" hint={`stock value Rs. ${totalStockValue.toLocaleString()}`} />
      </div>

      <TabCards dense theme={theme} cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
        tabs={TABS.map(t => ({ key: t.key, label: t.label, desc: t.desc, emoji: t.emoji, count: tabCounts[t.key] }))}
        active={tab} onChange={k => setTab(k as Tab)} />

      <div className="space-y-2.5">
        <SectionTitle emoji={modalEmoji} title={`${tabLabel}s`}
          sub={
            tab === 'categories' ? `${categories.length} product categor${categories.length === 1 ? 'y' : 'ies'}`
            : tab === 'products' ? `${products.length} stock item${products.length === 1 ? '' : 's'}`
            : tab === 'stockMovements' ? `${movements.length} movement${movements.length === 1 ? '' : 's'} tracked`
            : `${purchases.length} procurement record${purchases.length === 1 ? '' : 's'}`
          }
          right={<AddButton theme={theme} onClick={openCreate} label={`Add ${tabLabel}`} />} />

        <Panel>
          {renderTable()}
        </Panel>
      </div>

      {showModal && (
        <Modal wide theme={theme} emoji={modalEmoji} title={`${editing ? 'Edit' : 'Add New'} ${tabLabel}`}
          subtitle="Fill in the details below"
          onClose={() => setShowModal(false)}
          footer={
            <ModalFooter theme={theme} onCancel={() => setShowModal(false)} onSubmit={handleSubmit}
              submitLabel={`✅ ${editing ? 'Update' : 'Create'} ${tabLabel}`} />
          }>
          {renderForm()}
        </Modal>
      )}

      <DeleteConfirmModal open={!!confirmDelete} name={confirmDelete?.name || ''} label="item" onConfirm={handleDelete} onCancel={() => setConfirmDelete(null)} />

      {toastMsg && (
        <div className={`fixed bottom-6 right-6 px-5 py-3 rounded-2xl shadow-lg text-sm font-medium animate-slideUp z-[100] ${toastMsg.type === 'success' ? 'bg-sky-50 text-sky-700 border border-sky-200' : 'bg-rose-50 text-rose-700 border border-rose-200' }`}>
          {toastMsg.message}
        </div>
      )}
    </div>
  );
}
