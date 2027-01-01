const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

export const formatDay = (value) => day.format(new Date(value));
export const formatDayTime = (value) => `${day.format(new Date(value))}, ${time.format(new Date(value))}`;

export { rupeesToPaise } from '@ai-munim/shared';
export const paiseToInput = (paise) => (paise === null ? '' : String(paise / 100));
