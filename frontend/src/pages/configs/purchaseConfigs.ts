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
    { name: 'purchase_date', label: 'Order Date', type: 'nepali-date', required: true },
    { name: 'invoice_no', label: 'Invoice No', type: 'text' },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  columns: [
    { key: 'purchase_date', label: 'Date', type: 'date' },
    { key: 'product_name', label: 'Product' },
    { key: 'quantity', label: 'Qty', align: 'right' },
    { key: 'unit_price', label: 'Price', type: 'currency', align: 'right' },
    { key: 'total', label: 'Total', type: 'currency', align: 'right' },
    { key: 'supplier_name', label: 'Supplier' },
    { key: 'status', label: 'Status', type: 'badge', badgeColors: { pending: 'bg-amber-100 text-amber-700', received: 'bg-green-100 text-green-700', cancelled: 'bg-red-100 text-red-700' } },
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
    { name: 'supplier', label: 'Supplier', type: 'text', required: true },
    { name: 'invoice_no', label: 'Invoice No', type: 'text' },
    { name: 'purchase_date', label: 'Purchase Date', type: 'nepali-date', required: true },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  columns: [
    { key: 'purchase_date', label: 'Date', type: 'date' },
    { key: 'product_name', label: 'Product' },
    { key: 'quantity', label: 'Qty', align: 'right' },
    { key: 'unit_price', label: 'Price', type: 'currency', align: 'right' },
    { key: 'total', label: 'Total', type: 'currency', align: 'right' },
    { key: 'supplier', label: 'Supplier' },
  ],
};

export const purchaseReturnConfig: PageConfig = {
  title: 'Purchase Return',
  subtitle: 'Record purchase returns',
  endpoint: '/inventory/purchases/',
  fields: [
    { name: 'product', label: 'Product', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/inventory/products/', labelField: 'name', valueField: 'id' } },
    { name: 'quantity', label: 'Quantity', type: 'number', required: true, min: 1 },
    { name: 'reason', label: 'Return Reason', type: 'text', required: true },
    { name: 'return_date', label: 'Return Date', type: 'nepali-date', required: true },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  columns: [
    { key: 'return_date', label: 'Date', type: 'date' },
    { key: 'product_name', label: 'Product' },
    { key: 'quantity', label: 'Qty', align: 'right' },
    { key: 'reason', label: 'Reason' },
  ],
};

export const vendorPaymentPurchaseConfig: PageConfig = {
  title: 'Vendor Payment',
  subtitle: 'Record payments to suppliers',
  endpoint: '/inventory/purchases/',
  fields: [
    { name: 'supplier', label: 'Supplier', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/inventory/suppliers/', labelField: 'name', valueField: 'id' } },
    { name: 'amount', label: 'Payment Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'payment_mode', label: 'Payment Mode', type: 'dropdown', required: true, options: PAYMENT_MODES },
    { name: 'payment_date', label: 'Payment Date', type: 'nepali-date', required: true },
    { name: 'reference', label: 'Reference No', type: 'text' },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  columns: [
    { key: 'payment_date', label: 'Date', type: 'date' },
    { key: 'supplier_name', label: 'Supplier' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'payment_mode', label: 'Mode' },
    { key: 'reference_no', label: 'Reference' },
  ],
};

export const purchaseReportConfig: PageConfig = {
  title: 'Purchase Report',
  subtitle: 'View purchase history and summary',
  endpoint: '/inventory/purchases/',
  fields: [],
  columns: [
    { key: 'purchase_date', label: 'Date', type: 'date' },
    { key: 'product_name', label: 'Product' },
    { key: 'quantity', label: 'Qty', align: 'right' },
    { key: 'unit_price', label: 'Price', type: 'currency', align: 'right' },
    { key: 'total', label: 'Total', type: 'currency', align: 'right' },
    { key: 'supplier', label: 'Supplier' },
  ],
  filters: [
    { name: 'from_date', label: 'From', type: 'nepali-date' },
    { name: 'to_date', label: 'To', type: 'nepali-date' },
  ],
};
