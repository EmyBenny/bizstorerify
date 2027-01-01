export default function DashboardLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading workspace">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-lg bg-[#E4EDE3]" />
          <div className="h-4 w-72 rounded-md bg-[#ECF2EB]" />
        </div>
        <div className="h-9 w-36 rounded-full bg-[#E4EDE3]" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div key={idx} className="rounded-xl border border-[#DCE6DA] bg-white p-5">
            <div className="h-3 w-24 rounded bg-[#ECF2EB]" />
            <div className="mt-3 h-7 w-20 rounded bg-[#E4EDE3]" />
            <div className="mt-2 h-3 w-32 rounded bg-[#ECF2EB]" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="h-64 rounded-xl border border-[#DCE6DA] bg-white lg:col-span-2" />
        <div className="h-64 rounded-xl border border-[#DCE6DA] bg-white" />
      </div>
    </div>
  );
}
