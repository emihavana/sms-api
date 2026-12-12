import { AppError } from './AppError.js';

// "+254 712-345-678" -> "254712345678@s.whatsapp.net"
export function toJid(input) {
  const digits = String(input).replace(/\D/g, '');

  // A leading 0 means a local format (0712...). WhatsApp needs the country
  // code, and guessing it here would send messages to the wrong person.
  if (digits.startsWith('0')) {
    throw new AppError('Use international format without a leading 0, e.g. 254712345678', 422);
  }
  // International numbers are 8-15 digits (E.164 standard)
  if (digits.length < 8 || digits.length > 15) {
    throw new AppError('Invalid phone number. Example: 254712345678', 422);
  }
  return `${digits}@s.whatsapp.net`;
}

// The digits part only, used for the message log
export const jidToPhone = (jid) => jid.split('@')[0];