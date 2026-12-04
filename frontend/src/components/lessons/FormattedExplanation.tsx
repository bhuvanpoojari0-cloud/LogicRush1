import type { ReactNode } from "react";

interface FormattedExplanationProps {
  text: string;
}

function renderInlineFormatting(line: string): ReactNode[] {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.88em] text-indigo-900"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function FormattedExplanation({ text }: FormattedExplanationProps) {
  const normalized = text.replace(/\\n/g, "\n");
  const lines = normalized.split(/\r?\n/);
  const blocks: ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (line.startsWith("```")) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      blocks.push(
        <pre
          key={`code-${i}`}
          className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-3.5 text-xs sm:text-sm text-slate-100 font-mono leading-relaxed"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>
      );
      i += 1;
      continue;
    }

    if (!line) {
      blocks.push(<div key={`sp-${i}`} className="h-1" />);
      i += 1;
      continue;
    }

    if (line.startsWith("### ")) {
      blocks.push(
        <h4
          key={`h4-${i}`}
          className="font-display text-base font-bold text-slate-900 pt-2"
        >
          {renderInlineFormatting(line.slice(4))}
        </h4>
      );
      i += 1;
      continue;
    }

    if (line.startsWith("## ") || line.startsWith("# ")) {
      const heading = line.replace(/^#{1,3}\s+/, "");
      blocks.push(
        <h3
          key={`h3-${i}`}
          className="font-display text-lg font-bold text-indigo-950 pt-3 border-b border-slate-100 pb-1"
        >
          {renderInlineFormatting(heading)}
        </h3>
      );
      i += 1;
      continue;
    }

    if (line.startsWith("- ") || line.startsWith("* ")) {
      blocks.push(
        <div key={`ul-${i}`} className="flex items-start gap-2.5 pl-2">
          <span className="mt-2 h-1.5 w-1.5 rounded-full bg-indigo-600 shrink-0" />
          <span>{renderInlineFormatting(line.slice(2))}</span>
        </div>
      );
      i += 1;
      continue;
    }

    const numberedMatch = line.match(/^(\d+)\.\s+(.*)$/);
    if (numberedMatch) {
      blocks.push(
        <div key={`ol-${i}`} className="flex items-start gap-2.5 pl-1.5">
          <span className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-50 px-1.5 text-xs font-bold text-indigo-700 shrink-0">
            {numberedMatch[1]}
          </span>
          <span>{renderInlineFormatting(numberedMatch[2])}</span>
        </div>
      );
      i += 1;
      continue;
    }

    blocks.push(<p key={`p-${i}`}>{renderInlineFormatting(line)}</p>);
    i += 1;
  }

  return (
    <div className="space-y-2.5 text-sm sm:text-base leading-relaxed text-slate-700">
      {blocks}
    </div>
  );
}
