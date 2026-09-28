/** Free "send on WhatsApp" link: opens WhatsApp with the message typed in; the admin just taps Send */
export function waLink(mobile: string | null | undefined, text: string) {
  const digits = (mobile ?? "").replace(/\D/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
