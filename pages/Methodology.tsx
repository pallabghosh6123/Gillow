import React from 'react';
import { METHODOLOGY_DATE, METHODOLOGY_SECTIONS, METHODOLOGY_VERSION } from '../data/methodology';

const ToBeConfirmed = () => <span className="text-slate-500">To be confirmed</span>;

const SECTION_HEADING = 'text-xl font-semibold tracking-tight text-[#18428f]';

const Methodology: React.FC = () => (
  <div className="bg-white text-slate-900">
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-10 sm:px-6 lg:pt-14">
      <h1 className="text-3xl font-semibold leading-tight tracking-tight text-[#18428f] sm:text-4xl">
        How the patent quality score is calculated
      </h1>
      <p className="mt-4 text-base leading-7 text-slate-600">
        This page explains the quality score, out of 100, shown on each patent page.
      </p>

      <div className="mt-10 divide-y divide-[#e4e5e6] border-t border-[#e4e5e6]">
        {METHODOLOGY_SECTIONS.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-28 py-8">
            <h2 className={SECTION_HEADING}>{section.title}</h2>
            <div className="mt-3 space-y-4 text-base leading-7 text-slate-600">
              {section.paragraphs.length > 0 ? (
                section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)
              ) : (
                <p><ToBeConfirmed /></p>
              )}
            </div>
          </section>
        ))}

        <section id="version" className="scroll-mt-28 py-8">
          <h2 className={SECTION_HEADING}>Version and date</h2>
          <dl className="mt-3 grid gap-4 text-base leading-7 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-slate-500">Version</dt>
              <dd className="text-slate-900">{METHODOLOGY_VERSION || <ToBeConfirmed />}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate-500">Date</dt>
              <dd className="text-slate-900">{METHODOLOGY_DATE || <ToBeConfirmed />}</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  </div>
);

export default Methodology;
