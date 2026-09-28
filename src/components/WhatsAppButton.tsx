import { MessageCircle } from "lucide-react";
import { waLink } from "@/lib/whatsapp";

/** Opens WhatsApp with a ready-typed message (free; the admin taps Send in WhatsApp) */
export function WhatsAppButton({ mobile, text, label = "WhatsApp", className = "" }: {
  mobile: string | null | undefined; text: string; label?: string; className?: string;
}) {
  const href = waLink(mobile, text);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className={`btn btn-sm border border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 ${className}`}>
      <MessageCircle className="size-4" /> {label}
    </a>
  );
}
