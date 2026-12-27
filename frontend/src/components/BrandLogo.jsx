export default function BrandLogo({ showSubtitle = false, compact = false }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={compact ? 28 : 34}
        height={compact ? 28 : 34}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="8" fill="#4F46E5" />
        <path
          d="M9.5 11.5C9.5 10.3954 10.3954 9.5 11.5 9.5H16.5C17.6046 9.5 18.5 10.3954 18.5 11.5V12.5H11.5C10.3954 12.5 9.5 13.3954 9.5 14.5V11.5Z"
          fill="#E0E7FF"
        />
        <rect x="9.5" y="14.5" width="13" height="3.2" rx="1.6" fill="#FFFFFF" />
        <rect x="9.5" y="19.5" width="8.5" height="3.2" rx="1.6" fill="#C7D2FE" />
        <circle cx="21" cy="21.1" r="2.1" fill="#A5B4FC" />
      </svg>

      <div className="leading-tight">
        <span className="block text-[17px] font-semibold tracking-tight text-[var(--cf-text)]">
          Crew<span className="text-[var(--cf-primary-text)]">Flow</span>
        </span>
        {showSubtitle && (
          <span className="block text-[11px] font-medium text-[var(--cf-text-muted)]">
            Employee &amp; Task Platform
          </span>
        )}
      </div>
    </div>
  );
}
