import type { PageConfig } from '../../components/GenericCRUDPage';

function makeInventoryConfig(title: string, subtitle: string, categoryFilter?: string): PageConfig {
  return {
    title, subtitle,
    endpoint: '/inventory/products/',
    fields: [
      { name: 'name', label: 'Item Name', type: 'text', required: true },
      { name: 'sku', label: 'SKU', type: 'text' },
      { name: 'category', label: 'Category', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/inventory/categories/', labelField: 'name', valueField: 'id' } },
      { name: 'unit', label: 'Unit', type: 'text' },
      { name: 'purchase_price', label: 'Purchase Price', type: 'number', min: 0, prefix: 'Rs.' },
      { name: 'selling_price', label: 'Selling Price', type: 'number', min: 0, prefix: 'Rs.' },
      { name: 'current_stock', label: 'Current Stock', type: 'number', min: 0 },
      { name: 'min_stock_level', label: 'Min Stock Level', type: 'number', min: 0 },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'is_active', label: 'Active', type: 'checkbox', defaultValue: true },
    ],
    columns: [
      { key: 'sku', label: 'SKU' },
      { key: 'name', label: 'Name' },
      { key: 'category_name', label: 'Category' },
      { key: 'purchase_price', label: 'Purchase', type: 'currency', align: 'right' },
      { key: 'selling_price', label: 'Selling', type: 'currency', align: 'right' },
      { key: 'current_stock', label: 'Stock', align: 'right', render: (v: number, row: any) => `${v}${v <= (row.min_stock_level || 0) ? ' ⚠️' : ''}` },
      { key: 'is_active', label: 'Status', type: 'status' },
    ],
    filters: categoryFilter ? [{ name: 'category', label: 'Category', type: 'search-dropdown', apiOptions: { endpoint: '/inventory/categories/', labelField: 'name', valueField: 'id' } }] : undefined,
  };
}

export const schoolAssetsConfig = makeInventoryConfig('School Assets', 'Manage school fixed assets');
export const furnitureConfig = makeInventoryConfig('Furniture', 'Track furniture inventory');
export const computersConfig = makeInventoryConfig('Computers', 'Track computer equipment');
export const laboratoryConfig = makeInventoryConfig('Laboratory Equipment', 'Track laboratory items');
export const depreciationConfig: PageConfig = {
  title: 'Depreciation',
  subtitle: 'Track asset depreciation',
  endpoint: '/inventory/asset-depreciations/',
  fields: [
    { name: 'asset', label: 'Asset', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/inventory/products/', labelField: 'name', valueField: 'id' } },
    { name: 'depreciation_rate', label: 'Rate (%)', type: 'number', required: true, min: 0, max: 100 },
    { name: 'date', label: 'Date', type: 'nepali-date', adField: 'date', required: true },
    { name: 'depreciated_amount', label: 'Depreciated Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'current_value', label: 'Current Value', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  columns: [
    { key: 'asset_name', label: 'Asset' },
    { key: 'purchase_price', label: 'Purchase Price', type: 'currency', align: 'right' },
    { key: 'depreciation_rate', label: 'Rate', render: (v: number) => `${v}%` },
    { key: 'depreciated_amount', label: 'Depreciated', type: 'currency', align: 'right' },
    { key: 'current_value', label: 'Current Value', type: 'currency', align: 'right' },
  ],
};
export const assetRegisterConfig = makeInventoryConfig('Asset Register', 'Complete register of all school assets');
export const stockConfig = makeInventoryConfig('Stock', 'View current stock levels');
export const stationeryConfig = makeInventoryConfig('Stationery', 'Track stationery items',);
export const booksConfig = makeInventoryConfig('Books', 'Track book inventory');
export const uniformConfig = makeInventoryConfig('Uniforms', 'Track uniform inventory');
export const issueItemConfig: PageConfig = {
  title: 'Issue Item',
  subtitle: 'Record item issuances',
  endpoint: '/inventory/stock-movements/',
  defaultParams: { movement_type: 'Issue' },
  fields: [
    { name: 'product', label: 'Product', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/inventory/products/', labelField: 'name', valueField: 'id' } },
    { name: 'quantity', label: 'Quantity', type: 'number', required: true, min: 1 },
    { name: 'reference_no', label: 'Issued To / Reference', type: 'text', required: true },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  buildPayload: (f) => ({ ...f, movement_type: 'Issue', quantity: -Math.abs(Number(f.quantity)) }),
  columns: [
    { key: 'created_at', label: 'Date' },
    { key: 'product_name', label: 'Product' },
    { key: 'quantity', label: 'Qty', align: 'right' },
    { key: 'movement_type', label: 'Type', type: 'badge', badgeColors: { Issue: 'bg-rose-100 text-rose-700' } },
    { key: 'remarks', label: 'Remarks' },
  ],
};
export const receiveItemConfig: PageConfig = {
  title: 'Receive Item',
  subtitle: 'Record item receipts',
  endpoint: '/inventory/stock-movements/',
  defaultParams: { movement_type: 'Purchase' },
  fields: [
    { name: 'product', label: 'Product', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/inventory/products/', labelField: 'name', valueField: 'id' } },
    { name: 'quantity', label: 'Quantity', type: 'number', required: true, min: 1 },
    { name: 'unit_price', label: 'Unit Price', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'reference_no', label: 'Reference No', type: 'text' },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  buildPayload: (f) => ({ ...f, movement_type: 'Purchase', quantity: Math.abs(Number(f.quantity)) }),
  columns: [
    { key: 'created_at', label: 'Date' },
    { key: 'product_name', label: 'Product' },
    { key: 'quantity', label: 'Qty', align: 'right' },
    { key: 'movement_type', label: 'Type', type: 'badge', badgeColors: { Purchase: 'bg-green-100 text-green-700' } },
    { key: 'reference_no', label: 'Reference' },
  ],
};
export const stockReportConfig: PageConfig = {
  title: 'Stock Report',
  subtitle: 'View stock movement history',
  endpoint: '/inventory/stock-movements/',
  fields: [],
  columns: [
    { key: 'created_at', label: 'Date' },
    { key: 'product_name', label: 'Product' },
    { key: 'movement_type', label: 'Type', type: 'badge', badgeColors: { Purchase: 'bg-green-100 text-green-700', Issue: 'bg-rose-100 text-rose-700', Adjustment: 'bg-amber-100 text-amber-700' } },
    { key: 'quantity', label: 'Qty', align: 'right' },
    { key: 'unit_price', label: 'Price', type: 'currency', align: 'right' },
    { key: 'reference_no', label: 'Reference' },
  ],
  filters: [
    { name: 'product', label: 'Product', type: 'search-dropdown', apiOptions: { endpoint: '/inventory/products/', labelField: 'name', valueField: 'id' } },
    { name: 'movement_type', label: 'Type', type: 'dropdown', options: [{ label: 'All', value: '' }, { label: 'Purchase', value: 'Purchase' }, { label: 'Issue', value: 'Issue' }, { label: 'Adjustment', value: 'Adjustment' }] },
  ],
};
