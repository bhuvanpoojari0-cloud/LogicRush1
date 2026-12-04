import { Loader2, Sparkles } from "lucide-react";

interface PreviewSkeletonProps {
  label?: string;
}

export function PreviewSkeleton({
  label = "Preparing sample preview...",
}: PreviewSkeletonProps) {
  return (
    <div className="space-y-4 py-2" aria-busy="true" aria-label={label}>
      <div className="flex items-center gap-2 text-xs font-medium text-indigo-600">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <Sparkles className="h-3.5 w-3.5 text-violet-500" />
        <span>{label}</span>
      </div>
      <div className="space-y-2.5">
        <div className="h-4 w-3/4 rounded-md animate-shimmer" />
        <div className="h-3 w-1/2 rounded-md animate-shimmer" />
      </div>
      <div className="grid grid-cols-2 gap-3 pt-1">
        <div className="h-16 rounded-xl animate-shimmer" />
        <div className="h-16 rounded-xl animate-shimmer" />
      </div>
      <div className="h-14 rounded-xl animate-shimmer" />
    </div>
  );
}
