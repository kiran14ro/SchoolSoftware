/** Single shared NPR amount-in-words converter.
 *  ALWAYS generate words from the cash amount RECEIVED (payment.amount),
 *  never from Total Fee / Net Payable / Previous Due.
 */
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function convert(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
  if (n < 1000) return ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' and ' + convert(n % 100) : '');
  if (n < 100000) return convert(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 ? ' ' + convert(n % 1000) : '');
  if (n < 10000000) return convert(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 ? ' ' + convert(n % 100000) : '');
  return convert(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 ? ' ' + convert(n % 10000000) : '');
}

export function amountInWords(num: number | string): string {
  const value = Number(num || 0);
  if (!(value > 0)) return 'NPR Zero Rupees Only';
  const rupees = Math.floor(value);
  // NOTE: (value - rupees), NOT (rupees - value) — the reversed-operand bug
  // silently dropped paisa on some receipt pages.
  const paise = Math.round((value - rupees) * 100);
  let result = 'NPR ' + convert(rupees) + ' Rupees';
  if (paise > 0) result += ' and ' + convert(paise) + ' Paisa';
  return result + ' Only';
}

export default amountInWords;
