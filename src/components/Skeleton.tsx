/** Shimmering grey shapes shown for a moment while a screen loads */
export function ScreenSkeleton({ hero = false }: { hero?: boolean }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="animate-fade space-y-4">
      {hero ? <div className="skeleton h-40 rounded-[2rem]" /> : (
        <div className="space-y-2 pb-1">
          <div className="skeleton h-8 w-48" />
          <div className="skeleton h-4 w-64" />
        </div>
      )}
      <div className="grid grid-cols-3 gap-3">
        <div className="skeleton h-20" /><div className="skeleton h-20" /><div className="skeleton h-20" />
      </div>
      <div className="skeleton h-28" />
      <div className="skeleton h-28" />
    </div>
  );
}
