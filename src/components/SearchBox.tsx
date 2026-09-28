import { Search } from "lucide-react";

/** Plain GET form: works without JavaScript and keeps the search in the link */
export function SearchBox({ q, placeholder, extra }: { q?: string; placeholder: string; extra?: Record<string, string> }) {
  return (
    <form className="relative mb-4" role="search">
      {extra && Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-slate-400" />
      <input name="q" defaultValue={q} placeholder={placeholder} className="input pl-11" type="search" />
    </form>
  );
}
