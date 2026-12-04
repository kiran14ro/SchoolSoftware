import type { PageConfig } from '../../components/GenericCRUDPage';

const PAYMENT_MODES = [
  { label: 'Cash', value: 'cash' },
  { label: 'Bank Transfer', value: 'bank' },
  { label: 'Cheque', value: 'cheque' },
  { label: 'eSewa', value: 'esewa' },
  { label: 'Khalti', value: 'khalti' },
  { label: 'IME Pay', value: 'ime_pay' },
  { label: 'ConnectIPS', value: 'connect_ips' },
  { label: 'Other', value: 'other' },
];

export const suppliersPageConfig: PageConfig = {
  title: 'Suppliers',
  subtitle: 'Manage vendors and suppliers',
  endpoint: '/inventory/suppliers/',
  fields: [
    { name: 'name', label: 'Name', type: 'text', required: true },
    { name: 'company', label: 'Company', type: 'text' },
    { name: 'phone', label: 'Phone', type: 'text', required: true },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'address', label: 'Address', type: 'text' },
    { name: 'pan_no', label: 'PAN No.', type: 'text' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  columns: [
    { key: 'name', label: 'Name' },
    { key: 'company', label: 'Company' },
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email' },
    { key: 'pan_no', label: 'PAN' },
  ],
  searchFields: ['name', 'company'],
};

export const purchaseOrderConfig: PageConfig = {
  title: 'Purchase Order',
  subtitle: 'Create and manage purchase orders',
  endpoint: '/inventory/purchases/',
  fields: [
    { name: 'supplier', label: 'Supplier', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/inventory/suppliers/', labelField: 'name', valueField: 'id' } },
    { name: 'product', label: 'Product', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/inventory/products/', labelField: 'name', valueField: 'id' } },
    { name: 'quantity', label: 'Quantity', type: 'number', required: true, min: 1 },
    { name: 'unit_price', label: 'Unit Price', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'purchase_date', label: 'Order Date', type: 'nepali-date', adField: 'purchase_date', required: true },
    { name: 'invoice_no', label: 'Invoice No', type: 'text' },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  buildPayload: (f) => ({ ...f, total_amount: Number(f.quantity) * Number(f.unit_price) }),
  columns: [
    { key: 'purchase_date', label: 'Date', type: 'nepali-date' },
    { key: 'invoice_no', label: 'Invoice #' },
    { key: 'product_name', label: 'Product' },
    { key: 'quantity', label: 'Qty', align: 'right' },
    { key: 'unit_price', label: 'Price', type: 'currency', align: 'right' },
    { key: 'total_amount', label: 'Total', type: 'currency', align: 'right' },
    { key: 'supplier_name', label: 'Supplier' },
  ],
};

export const purchaseEntryConfig: PageConfig = {
  title: 'Purchase Entry',
  subtitle: 'Record purchase entries',
  endpoint: '/inventory/purchases/',
  fields: [
    { name: 'product', label: 'Product', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/inventory/products/', labelField: 'name', valueField: 'id' } },
    { name: 'quantity', label: 'Quantity', type: 'number', required: true, min: 1 },
    { name: 'unit_price', label: 'Unit Price', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'supplier', label: 'Supplier', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/inventory/suppliers/', labelField: 'name', valueField: 'id' } },
    { name: 'invoice_no', label: 'Invoice No', type: 'text' },
    { name: 'purchase_date', label: 'Purchase Date', type: 'nepali-date', adField: 'purchase_date', required: true },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  buildPayload: (f) => ({ ...f, total_amount: Number(f.quantity) * Number(f.unit_price) }),
  columns: [
    { key: 'purchase_date', label: 'Date', type: 'nepali-date' },
    { key: 'invoice_no', label: 'Invoice #' },
    { key: 'product_name', label: 'Product' },
    { key: 'quantity', label: 'Qty', align: 'right' },
    { key: 'unit_price', label: 'Price', type: 'currency', align: 'right' },
    { key: 'total_amount', label: 'Total', type: 'currency', align: 'right' },
    { key: 'supplier_name', label: 'Supplier' },
  ],
};

// There is no separate PurchaseReturn model. Returns are recorded as a
// Purchase row with a negative quantity and the reason in `remarks`.
export const purchaseReturnConfig: PageConfig = {
  title: 'Purchase Return',
  subtitle: 'Record purchase returns',
  endpoint: '/inventory/purchases/',
  fields: [
    { name: 'product', label: 'Product', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/inventory/products/', labelField: 'name', valueField: 'id' } },
    { name: 'quantity', label: 'Quantity', type: 'number', required: true, min: 1 },
    { name: 'unit_price', label: 'Unit Price', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'supplier', label: 'Supplier', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/inventory/suppliers/', labelField: 'name', valueField: 'id' } },
    { name: 'purchase_date', label: 'Return Date', type: 'nepali-date', adField: 'purchase_date', required: true },
    { name: 'remarks', label: 'Return Reason', type: 'text', required: true },
  ],
  buildPayload: (f) => ({
    ...f,
    quantity: -Math.abs(Number(f.quantity)),
    total_amount: -Math.abs(Number(f.quantity)) * Number(f.unit_price),
  }),
  columns: [
    { key: 'purchase_date', label: 'Date', type: 'nepali-date' },
    { key: 'product_name', label: 'Product' },
    { key: 'quantity', label: 'Qty', align: 'right' },
    { key: 'supplier_name', label: 'Supplier' },
    { key: 'remarks', label: 'Reason' },
  ],
};

// There is no VendorPayment model; payments are the purchase records
// themselves. Keep the page read-only so it shows real supplier payments.
export const vendorPaymentPurchaseConfig: PageConfig = {
  title: 'Vendor Payment',
  subtitle: 'Payments recorded through purchases',
  endpoint: '/inventory/purchases/',
  readOnly: true,
  fields: [],
  columns: [
    { key: 'purchase_date', label: 'Date', type: 'nepali-date' },
    { key: 'invoice_no', label: 'Invoice #' },
    { key: 'supplier_name', label: 'Supplier' },
    { key: 'product_name', label: 'Product' },
    { key: 'total_amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'remarks', label: 'Remarks' },
  ],
  filters: [
    { name: 'supplier', label: 'Supplier', type: 'search-dropdown', apiOptions: { endpoint: '/inventory/suppliers/', labelField: 'name', valueField: 'id' } },
  ],
};

export const purchaseReportConfig: PageConfig = {
  title: 'Purchase Report',
  subtitle: 'View purchase history and summary',
  endpoint: '/inventory/purchases/',
  readOnly: true,
  fields: [],
  columns: [
    { key: 'purchase_date', label: 'Date', type: 'nepali-date' },
    { key: 'invoice_no', label: 'Invoice #' },
    { key: 'product_name', label: 'Product' },
    { key: 'quantity', label: 'Qty', align: 'right' },
    { key: 'unit_price', label: 'Price', type: 'currency', align: 'right' },
    { key: 'total_amount', label: 'Total', type: 'currency', align: 'right' },
    { key: 'supplier_name', label: 'Supplier' },
  ],
  filters: [
    { name: 'from_date', label: 'From', type: 'nepali-date', adField: 'from_date' },
    { name: 'to_date', label: 'To', type: 'nepali-date', adField: 'to_date' },
    { name: 'supplier', label: 'Supplier', type: 'search-dropdown', apiOptions: { endpoint: '/inventory/suppliers/', labelField: 'name', valueField: 'id' } },
  ],
};
