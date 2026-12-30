import { formatRupees } from './money.js';

// The words of a polite udhaar reminder. The amount comes from the register, not from the AI.
export function reminderText({ customer, shopName, balancePaise }) {
  return `Namaste ${customer} ji, ${shopName} mein aapka ${formatRupees(balancePaise)} udhaar baaki hai. Jab suvidha ho, please de dijiye. Dhanyavaad.`;
}

// Opens WhatsApp with the message filled in. The shopkeeper still presses Send there.
export function reminderLink({ phone, ...details }) {
  if (!phone) return null;
  return `https://wa.me/91${phone}?text=${encodeURIComponent(reminderText(details))}`;
}
