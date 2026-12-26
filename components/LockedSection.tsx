import React from 'react';
import { Lock } from 'lucide-react';

type LockedSectionProps = {
  title: string;
  /** Use 3 when the section sits inside a group that already has an h2. */
  headingLevel?: 2 | 3;
  className?: string;
};

const BAR_WIDTHS = ['w-full', 'w-11/12', 'w-3/5'];

/**
 * Placeholder for a section that is not available yet.
 * The bars are empty on purpose: never put real or sample text behind the blur.
 */
const LockedSection: React.FC<LockedSectionProps> = ({ title, headingLevel = 2, className = '' }) => {
  const Heading = headingLevel === 3 ? 'h3' : 'h2';

  return (
    <div className={`rounded-xl border border-[#e4e5e6] bg-white p-6 shadow-[0_2px_6px_rgba(16,47,106,0.07)] ${className}`}>
      <div className="flex items-start gap-3">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e6f9fb] text-[#00bdcd]">
          <Lock size={18} aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2 pt-1">
          <Heading className="text-lg font-semibold leading-7 tracking-tight text-[#18428f]">{title}</Heading>
          <span className="rounded-full bg-[#e6f9fb] px-3 py-1.5 text-xs font-semibold leading-tight text-[#18428f]">
            Coming soon
          </span>
        </div>
      </div>
      <div className="pointer-events-none mt-5 select-none space-y-3 blur-[3px]" aria-hidden="true" data-nosnippet="">
        {BAR_WIDTHS.map((width) => (
          <div key={width} className={`h-3 rounded-full bg-[#e4e5e6] ${width}`} />
        ))}
      </div>
    </div>
  );
};

export default LockedSection;
