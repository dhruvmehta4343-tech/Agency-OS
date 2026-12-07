export default function InternalLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-7 w-64 rounded-lg bg-slate-200" />
        <div className="h-4 w-96 max-w-full rounded-md bg-slate-200/80" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-20 rounded-xl border border-slate-200 bg-white p-4"
          />
        ))}
      </div>
      <div className="space-y-3">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="h-28 rounded-xl border border-slate-200 bg-white p-4"
          />
        ))}
      </div>
    </div>
  );
}
