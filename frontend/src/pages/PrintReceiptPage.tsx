import ReprintReceiptPage from './ReprintReceiptPage';

// The Reports → Print Receipt link reuses the full receipt printer instead of
// the generic read-only payments table, which had no print action.
export default function PrintReceiptPage() {
  return (
    <ReprintReceiptPage
      title="Print Receipt"
      subtitle="Find and print payment receipts 💙"
    />
  );
}
