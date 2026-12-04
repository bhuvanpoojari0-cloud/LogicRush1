import { Link } from "react-router-dom";

interface BrandLogoProps {
  size?: "sm" | "md";
  inverted?: boolean;
}

export function BrandLogo({ size = "md", inverted = false }: BrandLogoProps) {
  const boxSize = size === "sm" ? "h-8 w-8 rounded-lg" : "h-9 w-9 rounded-xl";
  const textSize = size === "sm" ? "text-base" : "text-lg";

  return (
    <Link
      to="/"
      className="group inline-flex items-center gap-2.5 focus:outline-none"
    >
      <div
        className={`${boxSize} relative flex items-center justify-center bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 shadow-md shadow-indigo-500/25 transition-transform duration-200 group-hover:scale-105`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-5 w-5 text-white"
          aria-hidden="true"
        >
          <path
            d="M12 4.5L3.5 8.75L12 13L20.5 8.75L12 4.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M6.5 11.2V16.2C6.5 17.75 8.96 19.25 12 19.25C15.04 19.25 17.5 17.75 17.5 16.2V11.2"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="19.5" cy="14" r="1.4" fill="currentColor" />
        </svg>
      </div>
      <div className="flex flex-col leading-none">
        <span
          className={`font-display ${textSize} font-bold tracking-tight ${
            inverted ? "text-white" : "text-slate-900"
          }`}
        >
          EduMate{" "}
          <span
            className={
              inverted
                ? "text-violet-200"
                : "bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent"
            }
          >
            AI
          </span>
        </span>
        <span
          className={`text-[10px] font-medium tracking-wide uppercase ${
            inverted ? "text-blue-100/80" : "text-slate-400"
          }`}
        >
          Classroom Co-Pilot
        </span>
      </div>
    </Link>
  );
}
