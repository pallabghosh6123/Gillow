import React from 'react';
import { Patent } from '../types';
import { hasText } from '../utils/patentDisplay';

type SourcesSectionProps = {
  patent: Patent;
};

const SourcesSection: React.FC<SourcesSectionProps> = ({ patent }) => {
  const records = [
    { label: 'Publication number', value: patent.publicationNumber },
    { label: 'Application number', value: patent.applicationNumber },
  ].filter((record) => hasText(record.value));

  return (
    <div className="rounded-xl border border-[#e4e5e6] bg-white p-6 shadow-[0_2px_6px_rgba(16,47,106,0.07)]">
      <h2 className="text-lg font-semibold leading-7 tracking-tight text-[#18428f]">Sources</h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">Patent record used for this page.</p>
      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        {records.map((record) => (
          <div key={record.label}>
            <dt className="text-sm text-slate-500">{record.label}</dt>
            <dd className="mt-1 break-words text-base font-semibold tabular-nums text-slate-900">{record.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

export default SourcesSection;
