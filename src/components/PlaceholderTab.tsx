import { ArrowLeft } from "lucide-react";

interface PlaceholderTabProps {
  title: string;
  description: string;
  onReturnToNetwork: () => void;
}

export function PlaceholderTab({
  title,
  description,
  onReturnToNetwork,
}: PlaceholderTabProps) {
  return (
    <section className="mx-auto max-w-2xl rounded-[14px] border border-[#E3E6EE] bg-white p-8 text-center">
      <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
        Coming in Stage 2
      </p>
      <h2 className="font-heading mt-2 text-2xl font-bold text-[#111827]">
        {title}
      </h2>
      <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#4B5563]">
        {description}
      </p>
      <button
        type="button"
        onClick={onReturnToNetwork}
        className="mt-6 inline-flex items-center gap-1.5 rounded-lg border border-[#D8DCE6] bg-white px-4 py-2 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F3F5FA]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Network
      </button>
    </section>
  );
}
