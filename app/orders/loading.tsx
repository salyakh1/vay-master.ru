export default function OrdersLoading() {
  return (
    <div
      role="status"
      aria-label="Загружаем заказы"
      className="max-w-lg mx-auto p-3 space-y-3 motion-safe:animate-pulse"
    >
      <div className="h-36 rounded-xl bg-white" />
      {[1, 2, 3].map((n) => (
        <div key={n} className="h-48 rounded-2xl bg-white" />
      ))}
    </div>
  )
}
