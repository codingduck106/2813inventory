export default function ItemIdBadge({ itemId }: { itemId: string }) {
  return (
    <span className="id-badge inline-flex items-center rounded-[3px] border border-line bg-base px-2 py-0.5 font-mono text-xs font-medium tracking-tight text-ink">
      {itemId}
    </span>
  );
}
