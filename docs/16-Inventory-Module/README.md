# Volume 16: Inventory Module

## Overview

The Inventory module tracks product categories, stock levels, purchases, stock movements, and suppliers. It is fully implemented on the backend with DRF ViewSets and on the frontend with a tabbed single-page interface.

**Backend app:** `backend/apps/inventory/`
**Frontend page:** `frontend/src/pages/InventoryPage.tsx`
**API prefix:** `/api/inventory/`

---

## Data Model

### Category (`inventory_categories`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `name` | CharField(100) | `unique=True` |
| `description` | TextField | `blank=True` |
| `created_at` | DateTimeField | `auto_now_add=True` |

Ordered by `name`.

### Supplier

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `name` | CharField(200) | |
| `company` | CharField(200) | `blank=True` |
| `phone` | CharField(20) | |
| `email` | EmailField | `blank=True` |
| `address` | CharField(500) | `blank=True` |
| `pan_no` | CharField(50) | `blank=True` |
| `is_active` | BooleanField | default `True` |
| `notes` | TextField | `blank=True` |
| `created_at` | DateTimeField | `auto_now_add=True` |
| `updated_at` | DateTimeField | `auto_now=True` |

Ordered by `name`. No custom `db_table` — uses Django default `app_supplier`.

### Product (`inventory_products`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `name` | CharField(200) | |
| `sku` | CharField(50) | `unique=True`, Stock Keeping Unit |
| `category` | FK → Category | `CASCADE`, `related_name='products'` |
| `unit` | CharField(20) | default `'pcs'` |
| `purchase_price` | DecimalField(10,2) | default `0` |
| `selling_price` | DecimalField(10,2) | default `0` |
| `current_stock` | IntegerField | default `0` |
| `min_stock_level` | IntegerField | default `0`, low-stock alert |
| `barcode` | CharField(100) | `blank=True` |
| `description` | TextField | `blank=True` |
| `is_active` | BooleanField | default `True` |
| `created_at` | DateTimeField | `auto_now_add=True` |
| `updated_at` | DateTimeField | `auto_now=True` |

Ordered by `name`.

### StockMovement (`stock_movements`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `product` | FK → Product | `CASCADE`, `related_name='movements'` |
| `movement_type` | CharField(20) | Choices: `Purchase`, `Issue`, `Return`, `Adjustment`, `Transfer` |
| `quantity` | IntegerField | Positive = in, Negative = out |
| `reference_no` | CharField(80) | `blank=True` |
| `unit_price` | DecimalField(10,2) | default `0` |
| `total_amount` | DecimalField(12,2) | default `0` |
| `remarks` | TextField | `blank=True` |
| `created_by` | FK → User | `SET_NULL`, `null=True` |
| `created_at` | DateTimeField | `auto_now_add=True` |

Ordered by `-created_at`.

### Purchase (`purchases`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `product` | FK → Product | `CASCADE`, `related_name='purchases'` |
| `quantity` | IntegerField | |
| `unit_price` | DecimalField(10,2) | |
| `total_amount` | DecimalField(12,2) | |
| `supplier` | FK → Supplier | `CASCADE`, `related_name='purchases'` |
| `invoice_no` | CharField(50) | `blank=True` |
| `purchase_date` | DateField | |
| `purchase_date_bs` | CharField(20) | `blank=True`, Bikram Sambat |
| `remarks` | TextField | `blank=True` |
| `created_at` | DateTimeField | `auto_now_add=True` |

Ordered by `-purchase_date`.

### StockAdjustment (`stock_adjustments`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `product` | FK → Product | `CASCADE`, `related_name='adjustments'` |
| `old_quantity` | IntegerField | |
| `new_quantity` | IntegerField | |
| `difference` | IntegerField | |
| `reason` | CharField(200) | |
| `created_by` | FK → User | `SET_NULL`, `null=True` |
| `created_at` | DateTimeField | `auto_now_add=True` |

No default ordering.

---

## Backend Views & Serializers

**Views (`views.py`):**

All viewsets use `IsAuthenticated` permission. `ProductViewSet` switches serializers:
- `list` action → `ProductListSerializer`
- other actions → `ProductDetailSerializer`

Querysets use `select_related` to optimize:
- `Product`: `select_related('category')`
- `StockMovement`: `select_related('product', 'created_by')`
- `Purchase`: `select_related('product')`
- `StockAdjustment`: `select_related('product', 'created_by')`
- `Supplier`: no select_related (flat model)

**Serializers (`serializers.py`):**

| Serializer | Model | Fields | Notes |
|------------|-------|--------|-------|
| `CategorySerializer` | Category | `__all__` | |
| `ProductListSerializer` | Product | `id, name, sku, category_name, unit, current_stock, min_stock_level, selling_price, is_active` | `category_name` from `category.name` |
| `ProductDetailSerializer` | Product | `__all__` | `read_only_fields = created_at, updated_at` |
| `StockMovementSerializer` | StockMovement | `__all__` | `product_name`, `created_by_name` computed; `read_only_fields = created_at` |
| `PurchaseSerializer` | Purchase | `__all__` | `product_name` computed; `read_only_fields = created_at` |
| `StockAdjustmentSerializer` | StockAdjustment | `__all__` | `product_name`, `created_by_name` computed; `read_only_fields = created_at` |
| `SupplierSerializer` | Supplier | `__all__` | `read_only_fields = created_at, updated_at` |

---

## API Endpoints

Registered via DRF `DefaultRouter` in `urls.py`.

| Method | Endpoint | ViewSet | Action |
|--------|----------|---------|--------|
| GET | `/api/inventory/categories/` | CategoryViewSet | list |
| POST | `/api/inventory/categories/` | CategoryViewSet | create |
| GET | `/api/inventory/categories/{id}/` | CategoryViewSet | retrieve |
| PUT/PATCH | `/api/inventory/categories/{id}/` | CategoryViewSet | update |
| DELETE | `/api/inventory/categories/{id}/` | CategoryViewSet | destroy |
| GET | `/api/inventory/products/` | ProductViewSet | list (uses ProductListSerializer) |
| POST | `/api/inventory/products/` | ProductViewSet | create |
| GET | `/api/inventory/products/{id}/` | ProductViewSet | retrieve (uses ProductDetailSerializer) |
| PUT/PATCH | `/api/inventory/products/{id}/` | ProductViewSet | update |
| DELETE | `/api/inventory/products/{id}/` | ProductViewSet | destroy |
| GET | `/api/inventory/stock-movements/` | StockMovementViewSet | list |
| POST | `/api/inventory/stock-movements/` | StockMovementViewSet | create |
| GET/PUT/PATCH/DELETE | `/api/inventory/stock-movements/{id}/` | StockMovementViewSet | standard |
| GET | `/api/inventory/purchases/` | PurchaseViewSet | list |
| POST | `/api/inventory/purchases/` | PurchaseViewSet | create |
| GET/PUT/PATCH/DELETE | `/api/inventory/purchases/{id}/` | PurchaseViewSet | standard |
| GET | `/api/inventory/stock-adjustments/` | StockAdjustmentViewSet | list |
| POST | `/api/inventory/stock-adjustments/` | StockAdjustmentViewSet | create |
| GET/PUT/PATCH/DELETE | `/api/inventory/stock-adjustments/{id}/` | StockAdjustmentViewSet | standard |
| GET | `/api/inventory/suppliers/` | SupplierViewSet | list |
| POST | `/api/inventory/suppliers/` | SupplierViewSet | create |
| GET/PUT/PATCH/DELETE | `/api/inventory/suppliers/{id}/` | SupplierViewSet | standard |

Note: No custom actions (`@action`) are defined on any ViewSet.

---

## Frontend — InventoryPage

**File:** `frontend/src/pages/InventoryPage.tsx`

Uses a tab interface with four tabs: `categories`, `products`, `stockMovements`, `purchases`.

**State:**
- Separate arrays for each resource (`categories`, `products`, `movements`, `purchases`)
- Shared modal state (`showModal`, `editing`, `form`) — the same modal is reused across tabs
- `confirmDelete` state for delete confirmation
- `toast` for notifications

**Data loading:**
- `useEffect` on mount calls `Promise.all` on four fetch helpers
- Product list also fetches categories (for the category dropdown in the product form)

**Tabs & Tables:**
- **Categories:** Name, Description, Actions (Edit/Delete)
- **Products:** SKU, Name, Category, Unit, Purchase Price, Selling Price, Stock (with low-stock badge when `current_stock <= min_stock_level`), Min Stock, Status, Actions
- **Stock Movements:** Date, Product, Type badge (`IN`/`OUT`/`ADJUSTMENT`), Qty, Ref No, Total, Remarks, Actions (Edit only — no delete button in the table for movements)
- **Purchases:** Date, Product, Qty, Unit Price, Total, Supplier, Invoice No, Actions (Edit/Delete)

**Forms:**
- Category: Name, Description
- Product: Name, SKU, Category (select from loaded categories), Unit, Purchase Price, Selling Price, Current Stock, Min Stock Level, Barcode, Description, Active checkbox
- Stock Movement: Product (select), Movement Type (select: IN/OUT/ADJUSTMENT), Quantity, Unit Price, Reference No, Remarks. Note: the frontend form uses `IN`/`OUT`/`ADJUSTMENT` values, which don't match the backend model choices (`Purchase`/`Issue`/`Return`/`Adjustment`/`Transfer`) — this is a mismatch that would need alignment.
- Purchase: Product (select), Quantity, Unit Price, Supplier (text input, not a foreign key select), Invoice No, Purchase Date (NepaliDateField), Remarks

**Delete:** Confirmation modal with Cancel/Delete buttons. Deletes are per-tab scoped.

**Toast:** Custom animated toast fixed at bottom-right, 3-second auto-dismiss.

---

## Frontend API Integration

**File:** `frontend/src/api/index.ts`

```ts
export const inventoryApi = {
  categories: crud<InventoryCategory>('/inventory/categories/'),
  products: crud<Product>('/inventory/products/'),
  stockMovements: (params) => api.get<PaginatedResponse<StockMovement>>('/inventory/stock-movements/', { params }),
  purchases: crud<Purchase>('/inventory/purchases/'),
};
```

Note: `stockMovements` uses a custom list function (not `crud`) because the backend doesn't expose a standard list/create via the same shape, though the ViewSet does support full CRUD. The frontend uses `api.post('/inventory/stock-movements/', form)` directly for creation rather than `inventoryApi.stockMovements.create`.

**Types used:**
- `InventoryCategory`
- `Product`
- `StockMovement`
- `Purchase`

The `Supplier` type exists in `types/index.ts` (referenced from `supplierApi`) but is not consumed by `InventoryPage.tsx`.

---

## Implementation Notes

- **Low-stock alert logic** is purely frontend (`p.current_stock <= p.min_stock_level`) — no backend enforcement or automatic alerts.
- **Supplier foreign key**: The `Purchase` model has `supplier` as a FK to `Supplier`, but the frontend `EMPTY_PURCHASE` and form treat `supplier` as a text string, not an ID select. This would cause errors on create/update unless the serializer coerces it or the backend field definition differs from what's documented here.
- **No bulk operations**: Each create/update/delete operates on one record at a time.
- **No search/filter**: The frontend loads all records; filtering is not implemented in the UI.
