// Money is always whole paise inside the app. Rupees appear only on the screen.

// 28 -> 2800, "10.5" -> 1050. Math.round removes tiny decimal errors like 1050.0000001.
export const toPaise = (rupees) => Math.round(Number(rupees) * 100);

// 123456 -> "₹1,234.56", 2800 -> "₹28" (Indian commas: ₹1,00,000)
export function formatRupees(paise) {
  const hasPaise = paise % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}
