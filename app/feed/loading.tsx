export default function FeedLoading() {
  return (
    <div className="min-h-screen bg-[#f4f4f4] max-w-lg mx-auto w-full pb-24 animate-pulse">
      <div className="h-12 border-b border-[#e8e8e8] bg-white" />
      <div className="grid grid-cols-3 gap-1.5 p-2">
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} className="aspect-square rounded-[12px] bg-[#ececec]" />
        ))}
      </div>
    </div>
  )
}
