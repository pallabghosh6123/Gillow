import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Building2,
  FileText,
  Filter,
  Lightbulb,
  Loader2,
  Search,
  TrendingUp,
  X,
} from 'lucide-react';
import PatentCard from '../components/PatentCard';
import LockedSection from '../components/LockedSection';
import { useGillow } from '../context/GillowContext';
import { DomainDetail as DomainDetailData, Patent } from '../types';
import { api } from '../utils/api';
import {
  domainCompanyForPatent,
  domainPublicationYearForPatent,
  getDomainFilterOptions,
  getTopPatents,
} from '../data/domainDetails';
import { BubbleChart } from '../components/BubbleChart';
import { formatShare, hasText } from '../utils/patentDisplay';
import { trackEvent } from '../utils/analytics';

type SortMode = 'score' | 'newest' | 'citations' | 'family';

const SELECT_CLASS =
  'rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 shadow-sm outline-none transition focus:border-[#00bdcd] focus:ring-2 focus:ring-[#00bdcd]/20';

const patentCompanies = (patent: Patent) => {
  const values = [
    ...patent.currentAssignees,
    ...patent.originalAssignees,
    patent.assignee.name,
  ];
  return Array.from(new Set(values.map((value) => value.trim()).filter(hasText)));
};

const patentScore = (patent: Patent) =>
  (patent.totalPatentScore || 0) * 1000 +
  (patent.qualityScore || 0) * 10 +
  (patent.forwardCitationsCount || 0) +
  (patent.familySize || 0);

const latestPatentTime = (patent: Patent) => {
  const parsed = new Date(patent.filingDate || patent.publicationDate);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
};

const matchesQuery = (patent: Patent, query: string) => {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;

  return [
    patent.publicationNumber,
    patent.applicationNumber,
    patent.title,
    patent.abstract,
    patent.subdomain,
    patent.primaryCpc,
    ...patent.cpcs,
    ...patent.ipcs,
    ...patentCompanies(patent),
  ]
    .filter(hasText)
    .some((value) => value.toLowerCase().includes(normalized));
};

const AssigneeCompetitiveLandscape = ({
  domain,
  onSelectAssignee,
}: {
  domain: DomainDetailData;
  onSelectAssignee: (assignee: string) => void;
}) => {
  if (domain.patents.length === 0) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <EmptyState title="No assignee data" text="Assignee information is not available for this domain yet." />
      </section>
    );
  }

  return (
    <section className="h-[600px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:h-[700px]">
      <BubbleChart
        patents={domain.patents}
        onSelectAssignee={onSelectAssignee}
      />
    </section>
  );
};

const EmptyState = ({ title, text }: { title: string; text: string }) => (
  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
    <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-white text-slate-400 shadow-sm">
      <Lightbulb size={20} />
    </div>
    <h3 className="text-base font-semibold text-slate-900">{title}</h3>
    <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">{text}</p>
  </div>
);

const SectionHeading = ({ title }: { title: string }) => (
  <div>
    <h2 className="text-3xl font-semibold tracking-tight text-slate-900">{title}</h2>
  </div>
);

const TopPatents = ({ patents, unscoredCount }: { patents: Patent[]; unscoredCount: number }) => (
  <section id="top-patents" className="space-y-5">
    <SectionHeading title="Top patents by quality score" />
    {patents.length === 0 ? (
      <p className="text-sm leading-6 text-slate-600">Quality scores are missing for the patents in this domain, so they cannot be ranked.</p>
    ) : (
    <>
    <p className="max-w-3xl text-sm leading-6 text-slate-600">
      Ranked by quality score, out of 100. Ties are ordered by forward citations, then patent number.{' '}
      {unscoredCount > 0 && `${unscoredCount.toLocaleString()} patents have no quality score and are not ranked. `}
      <Link to="/methodology" className="whitespace-nowrap font-medium text-[#18428f] underline underline-offset-2 hover:no-underline">
        How is this calculated?
      </Link>
    </p>
    <ol className="divide-y divide-[#e4e5e6] rounded-xl border border-[#e4e5e6] bg-white">
      {patents.map((patent, index) => (
        <li key={patent.publicationNumber}>
          <Link to={`/patent/${patent.publicationNumber}`} className="flex items-start gap-4 p-4 transition hover:bg-slate-50 sm:items-center sm:px-6">
            <span className="w-5 shrink-0 text-base font-semibold tabular-nums text-slate-500">{index + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold leading-6 text-[#18428f]">{patent.title}</span>
              <span className="mt-1 block text-sm text-slate-500">
                {patent.publicationNumber}
                {hasText(patent.assignee.name) && `, ${patent.assignee.name}`}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-2xl font-semibold leading-none tabular-nums text-[#18428f]">{patent.qualityScore}</span>
              <span className="mt-1 block text-xs text-slate-500">Quality score</span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
    </>
    )}
  </section>
);

const yearRange = (values: string[]) => {
  const years = values.map((value) => new Date(value).getFullYear()).filter((year) => !Number.isNaN(year)).sort((a, b) => a - b);
  if (years.length === 0) return 'Not available';
  const [first, last] = [years[0], years[years.length - 1]];
  return first === last ? String(first) : `${first} to ${last}`;
};

// Every line here restates something in the patent records or in the code that calculates this page.
const DomainSources = ({ domain }: { domain: DomainDetailData }) => {
  const { patents } = domain;
  const types = new Map<string, number>();
  patents.forEach((patent) => {
    if (hasText(patent.patentType)) types.set(patent.patentType, (types.get(patent.patentType) || 0) + 1);
  });
  const withoutValue = patents.filter((patent) => !(patent.valuationEstimate > 0)).length;
  const rows = [
    { label: 'Records', value: `${patents.length.toLocaleString()} patent records` },
    { label: 'Record types', value: Array.from(types, ([type, count]) => `${type}: ${count.toLocaleString()}`).join(', ') },
    { label: 'Filing years', value: yearRange(patents.map((patent) => patent.filingDate)) },
    { label: 'Publication years', value: yearRange(patents.map((patent) => patent.publicationDate)) },
    { label: 'Companies', value: 'Current assignees, or original assignees where no current one is listed.' },
    { label: 'Family size', value: 'INPADOC family members listed in each record.' },
    {
      label: 'Indicative values',
      value: `The valuation given in each record.${withoutValue > 0 ? ` ${withoutValue.toLocaleString()} records have none.` : ''}`,
    },
  ].filter((row) => row.value);

  return (
    <section id="sources" className="rounded-xl border border-[#e4e5e6] bg-white p-6">
      <h2 className="text-xl font-semibold tracking-tight text-[#18428f]">Sources</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
        Figures on this page are calculated from a copy of the patent records stored with this site, not from live search, so totals can differ from search results.
      </p>
      <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.label}>
            <dt className="text-sm text-slate-500">{row.label}</dt>
            <dd className="mt-1 text-sm font-medium leading-6 text-slate-900">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

const FilterSelect = ({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) => (
  <label className="flex min-w-0 flex-col gap-1">
    <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{label}</span>
    <select value={value} onChange={(event) => onChange(event.target.value)} className={SELECT_CLASS}>
      <option value="all">All</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  </label>
);

const DomainDetail: React.FC = () => {
  const { domainSlug } = useParams();
  const navigate = useNavigate();
  const { favorites, toggleFavorite } = useGillow();
  const [domain, setDomain] = useState<DomainDetailData | null>(null);
  const [allDomains, setAllDomains] = useState<DomainDetailData[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [selectedTechnology, setSelectedTechnology] = useState('all');
  const [selectedCompany, setSelectedCompany] = useState('all');
  const [selectedYear, setSelectedYear] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [sortBy, setSortBy] = useState<SortMode>('score');
  const [visibleCount, setVisibleCount] = useState(12);
  const patentsSectionRef = useRef<HTMLElement | null>(null);
  const [patentsScrollToken, setPatentsScrollToken] = useState(0);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      window.scrollTo({ top: 0, behavior: 'auto' });

      if (!domainSlug) {
        setDomain(null);
        setAllDomains(await api.getDomains());
        setLoading(false);
        return;
      }

      try {
        const [nextDomain, domains] = await Promise.all([
          api.getDomain(domainSlug),
          api.getDomains(),
        ]);
        if (!active) return;
        setDomain(nextDomain || null);
        setAllDomains(domains);
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [domainSlug]);

  useEffect(() => {
    setVisibleCount(12);
  }, [query, selectedCompany, selectedStatus, selectedTechnology, selectedYear, sortBy]);

  useEffect(() => {
    if (patentsScrollToken === 0) return;

    const frame = window.requestAnimationFrame(() => {
      patentsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [patentsScrollToken, visibleCount]);

  const filterOptions = useMemo(
    () =>
      domain
        ? getDomainFilterOptions(domain)
        : { technologies: [], companies: [], years: [], statuses: [] },
    [domain],
  );

  const filteredPatents = useMemo(() => {
    if (!domain) return [];

    return domain.patents
      .filter((patent) => {
        if (!matchesQuery(patent, query)) return false;
        if (selectedTechnology !== 'all' && (patent.subdomain || 'General') !== selectedTechnology) return false;
        if (selectedCompany !== 'all' && !patentCompanies(patent).includes(selectedCompany)) return false;
        if (selectedYear !== 'all' && String(domainPublicationYearForPatent(patent) || '') !== selectedYear) return false;
        if (selectedStatus !== 'all' && patent.legalStatus !== selectedStatus) return false;
        return true;
      })
      .sort((left, right) => {
        if (sortBy === 'newest') return latestPatentTime(right) - latestPatentTime(left);
        if (sortBy === 'citations') return right.forwardCitationsCount - left.forwardCitationsCount;
        if (sortBy === 'family') return right.familySize - left.familySize;
        return patentScore(right) - patentScore(left);
      });
  }, [domain, query, selectedCompany, selectedStatus, selectedTechnology, selectedYear, sortBy]);

  const activeFilterCount = [
    query.trim(),
    selectedTechnology !== 'all',
    selectedCompany !== 'all',
    selectedYear !== 'all',
    selectedStatus !== 'all',
  ].filter(Boolean).length;

  const trendSlice = useMemo(() => (domain ? domain.trends : []), [domain]);
  const maxTrendCount = Math.max(...trendSlice.map((trend) => trend.count), 1);
  const trendChartHeight = Math.min(280, Math.max(190, 150 + trendSlice.length * 8));
  const trendMaxBarHeight = Math.max(90, trendChartHeight - 34);
  const trendChartMinWidth = trendSlice.length * 25;
  const topPatents = useMemo(() => (domain ? getTopPatents(domain) : []), [domain]);
  const visiblePatents = filteredPatents.slice(0, visibleCount);

  const resetFilters = () => {
    setQuery('');
    setSelectedTechnology('all');
    setSelectedCompany('all');
    setSelectedYear('all');
    setSelectedStatus('all');
    setSortBy('score');
  };

  const scrollToPatentsSection = () => {
    setPatentsScrollToken((token) => token + 1);
  };

  if (loading) {
    return (
      <div className="flex min-h-[80vh] items-center justify-center bg-white">
        <Loader2 size={32} className="animate-spin text-[#00bdcd]" />
      </div>
    );
  }

  if (!domain) {
    return (
      <div className="min-h-[80vh] bg-white px-6 py-16">
        <div className="mx-auto max-w-4xl text-center">
          <div className="mx-auto mb-8 flex h-16 w-16 items-center justify-center rounded-3xl bg-blue-50 text-[#00bdcd]">
            <Search size={28} />
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Domain not found</h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-slate-500">
            We could not match that domain URL to the current patent dataset.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              <ArrowLeft size={16} /> Back to Home
            </button>
            <Link
              to="/#domains"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:border-[#00bdcd] hover:text-[#00bdcd]"
            >
              View domains <ArrowRight size={16} />
            </Link>
          </div>

          {allDomains.length > 0 && (
            <div className="mt-12 grid gap-3 sm:grid-cols-2">
              {allDomains.map((item) => (
                <Link
                  key={item.slug}
                  to={`/domains/${item.slug}`}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:border-[#00bdcd] hover:bg-white"
                >
                  <p className="font-semibold text-slate-900">{item.name}</p>
                  <p className="mt-1 text-sm text-slate-500">{item.patents.length.toLocaleString()} patents</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="border-b border-[#e4e5e6] bg-[#f7f7f8]">
        <div className="mx-auto max-w-[1320px] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
          <div className="mb-8 flex flex-wrap items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 transition hover:border-[#00bdcd] hover:text-[#00bdcd]"
            >
              <ArrowLeft size={16} />
              Home
            </Link>
            <Link
              to="/#domains"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 transition hover:border-[#00bdcd] hover:text-[#00bdcd]"
            >
              Domain list
            </Link>
          </div>

          <h1 className="max-w-4xl text-4xl font-bold leading-tight tracking-tight text-slate-900 md:text-6xl">
            {domain.name}
          </h1>
          <h2 className="mt-8 text-xl font-semibold tracking-tight text-[#18428f]">What this domain covers</h2>
          <p className="mt-2 max-w-3xl text-base leading-7 text-slate-600 md:text-lg">{domain.description}</p>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] space-y-12 px-4 py-12 sm:px-6 lg:px-8">
        <section id="key-numbers" className="space-y-5">
          <SectionHeading title="Key numbers" />
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
            {domain.stats.map((stat) => (
              <div key={stat.key} className="flex flex-col rounded-xl border border-[#e4e5e6] bg-white p-4 shadow-[0_2px_6px_rgba(16,47,106,0.07)] sm:p-5 last:col-span-2 lg:last:col-span-1">
                <dt className="order-2 mt-1 text-sm font-semibold text-slate-700">{stat.label}</dt>
                <dd className="order-1 whitespace-nowrap text-xl font-semibold tabular-nums text-[#18428f] sm:text-2xl">{stat.value}</dd>
                {stat.helper && <dd className="order-3 mt-1 text-xs leading-5 text-slate-500">{stat.helper}</dd>}
              </div>
            ))}
          </dl>
        </section>

        <section id="clusters" className="space-y-5">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#00bdcd]">Solution Areas</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">Technology clusters</h2>
            </div>

            {domain.technologies.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {domain.technologies.slice(0, 8).map((technology) => {
                  const isActive = selectedTechnology === technology.name;
                  return (
                    <button
                      key={technology.slug}
                      type="button"
                      onClick={() => {
                        trackEvent('Subdomain Selected', {
                          domain: domain.name,
                          subdomain: technology.name,
                          source: 'domain-detail',
                        });
                        setSelectedTechnology(isActive ? 'all' : technology.name);
                        scrollToPatentsSection();
                      }}
                      aria-pressed={isActive}
                      className={`rounded-2xl border bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#00bdcd] ${
                        isActive ? 'border-[#00bdcd] ring-2 ring-[#00bdcd]/15' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900">{technology.name}</h3>
                          <p className="mt-1 text-sm text-slate-500">
                            {technology.patentCount.toLocaleString()} patents - {formatShare(technology.patentCount, domain.patents.length)} of domain
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-[#00bdcd]" style={{ width: `${(technology.patentCount / domain.patents.length) * 100}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <EmptyState title="No solution areas yet" text="Subdomain data is not available for this domain in the current dataset." />
            )}

            <LockedSection title="Problems each technology cluster solves" headingLevel={3} />
        </section>

        <TopPatents
          patents={topPatents}
          unscoredCount={domain.patents.filter((patent) => !(patent.qualityScore > 0)).length}
        />

        <section className="space-y-6" id="domain-patents" ref={patentsSectionRef} style={{ scrollMarginTop: '96px' }}>
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#00bdcd]">Related Documents</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">All patents</h2>
            </div>
            <div className="text-sm font-medium text-slate-500">
              Showing <span className="text-slate-900">{visiblePatents.length}</span> of{' '}
              <span className="text-slate-900">{filteredPatents.length}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
            <div className="grid gap-4 lg:grid-cols-[minmax(240px,1.2fr)_repeat(4,minmax(150px,1fr))_150px]">
              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Search</span>
                <span className="relative">
                  <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Title, patent number, assignee..."
                    className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm font-medium text-slate-700 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-[#00bdcd] focus:ring-2 focus:ring-[#00bdcd]/20"
                  />
                </span>
              </label>

              <FilterSelect label="Area" value={selectedTechnology} options={filterOptions.technologies} onChange={setSelectedTechnology} />
              <FilterSelect label="Company" value={selectedCompany} options={filterOptions.companies} onChange={setSelectedCompany} />
              <FilterSelect label="Publication Year" value={selectedYear} options={filterOptions.years} onChange={setSelectedYear} />
              <FilterSelect label="Status" value={selectedStatus} options={filterOptions.statuses} onChange={setSelectedStatus} />

              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Sort</span>
                <select value={sortBy} onChange={(event) => setSortBy(event.target.value as SortMode)} className={SELECT_CLASS}>
                  <option value="score">Strength</option>
                  <option value="newest">Newest</option>
                  <option value="citations">Citations</option>
                  <option value="family">Family Size</option>
                </select>
              </label>
            </div>

            {activeFilterCount > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
                <span className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-white">
                  <Filter size={12} />
                  {activeFilterCount} active
                </span>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-[#00bdcd] hover:text-[#00bdcd]"
                >
                  <X size={12} />
                  Clear filters
                </button>
              </div>
            )}
          </div>

          {visiblePatents.length > 0 ? (
            <>
              <div className="grid grid-cols-1 gap-8 md:grid-cols-2 xl:grid-cols-3">
                {visiblePatents.map((patent) => (
                  <PatentCard
                    key={patent.publicationNumber}
                    patent={patent}
                    href={`/patent/${patent.publicationNumber}`}
                    isFavorite={favorites.includes(patent.id)}
                    onToggleFavorite={() => toggleFavorite(patent.id)}
                  />
                ))}
              </div>

              {visibleCount < filteredPatents.length && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      trackEvent('CTA Clicked', { label: 'Load More Patents', source: 'domain-detail' });
                      setVisibleCount((count) => count + 12);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-slate-800 active:scale-95"
                  >
                    Load more patents <ArrowRight size={16} />
                  </button>
                </div>
              )}
            </>
          ) : (
            <EmptyState title="No patents match these filters" text="Adjust the search or filters to see related patent records for this domain." />
          )}
        </section>

        <section id="companies" className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Key Players</p>
                <h2 className="mt-1 text-xl font-semibold text-slate-900">Leading companies</h2>
              </div>
              <Building2 size={20} className="text-[#00bdcd]" />
            </div>
            {domain.companies.length > 0 ? (
              <div className="grid gap-3 md:grid-cols-2">
                {domain.companies.slice(0, 8).map((company, index) => (
                  <button
                    key={company.name}
                    type="button"
                    onClick={() => {
                      trackEvent('CTA Clicked', {
                        label: 'Key Player',
                        value: company.name,
                        source: 'domain-detail',
                      });
                      setSelectedCompany(company.name);
                      scrollToPatentsSection();
                    }}
                    className="flex w-full items-center justify-between gap-4 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-left transition hover:border-[#00bdcd] hover:bg-white"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-slate-500 shadow-sm">
                        {index + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-slate-800">{company.name}</span>
                        <span className="text-xs text-slate-500">
                          {formatShare(company.patentCount, domain.patents.length)} share{company.latestFilingYear ? ` - latest ${company.latestFilingYear}` : ''}
                        </span>
                      </span>
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-slate-500">{company.patentCount}</span>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState title="No company data" text="Assignee information is not available for this domain yet." />
            )}
          </section>

          <AssigneeCompetitiveLandscape
            domain={domain}
            onSelectAssignee={(assignee) => {
              setSelectedCompany(assignee);
              document.getElementById('domain-patents')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />

          <section id="filing-trend" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#00bdcd]">Year-wise Activity</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">Filing trend</h2>
              </div>
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-600">
                <TrendingUp size={16} className="text-[#00bdcd]" />
                {domain.patents.length.toLocaleString()} total records
              </div>
            </div>

            <p className="mb-6 max-w-3xl text-sm leading-6 text-slate-600">
              Patents by filing year. These records were published in {yearRange(domain.patents.map((patent) => patent.publicationDate))}.
            </p>

            {trendSlice.length > 0 ? (
              <div className="overflow-x-auto pb-2">
                <div className="flex items-end gap-1 sm:gap-3" style={{ minWidth: `${trendChartMinWidth}px` }}>
                  {trendSlice.map((trend) => {
                    const height = (trend.count / maxTrendCount) * trendMaxBarHeight;
                    return (
                      <div key={trend.year} className="flex min-w-0 flex-1 flex-col items-center gap-3">
                        <div
                          className="relative flex w-full items-end border-b border-[#e4e5e6]"
                          style={{ height: `${trendChartHeight}px` }}
                        >
                          <p
                            className="absolute left-1/2 -translate-x-1/2 text-[11px] font-semibold tabular-nums sm:text-sm text-slate-900"
                            style={{ bottom: `${height + 4}px` }}
                          >
                            {trend.count}
                          </p>
                          <div
                            className="w-full rounded-t bg-[#00bdcd] transition"
                            style={{ height: `${height}px` }}
                            title={`${trend.count} filing${trend.count === 1 ? '' : 's'} in ${trend.year}`}
                          />
                        </div>
                        <div className="text-center">
                          <p className="text-[10px] tracking-tight text-slate-500 sm:text-xs sm:tracking-normal">{trend.year}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <EmptyState title="No trend data" text="Filing dates are not available for this domain yet." />
            )}
          </section>
        </section>

        <LockedSection title="Key findings" />
        <LockedSection title="Common questions" />

        <DomainSources domain={domain} />

        <section className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-6 md:grid-cols-2">
          <div className="flex items-start gap-3">
            <FileText size={20} className="mt-1 text-[#00bdcd]" />
            <div>
              <p className="font-semibold text-slate-900">Patent records</p>
              <p className="mt-1 text-sm leading-6 text-slate-500">
                Records link back to the live patent detail page for legal status, claims, citations, and valuation details.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <BarChart3 size={20} className="mt-1 text-[#00bdcd]" />
            <div>
              <p className="font-semibold text-slate-900">Data-driven sections</p>
              <p className="mt-1 text-sm leading-6 text-slate-500">
                Empty data is hidden or shown with fallbacks, so future domain fields can be added without duplicate pages.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default DomainDetail;
