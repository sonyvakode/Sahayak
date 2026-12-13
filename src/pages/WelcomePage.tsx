import { Link, useNavigate } from 'react-router-dom';
import {
  Mic,
  Users,
  Activity,
  Wallet,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { WorkflowScreenLayout } from '../components/WorkflowScreenLayout';
import { useAuth } from '../context/AuthContext';
import { LANGUAGE_OPTIONS, getCopy } from '../i18n/translations';
import type { SupportedLanguage } from '../types';

const FEATURE_META = [
  { icon: Mic, to: '/voice-intake', bg: 'bg-[#E9E3F5]/60' },
  { icon: Users, to: '/work-allocation', bg: 'bg-[#DCEFE3]/70' },
  { icon: Activity, to: '/order-progress', bg: 'bg-[#E9E3F5]/60' },
  { icon: Wallet, to: '/payout-summary', bg: 'bg-[#DCEFE3]/70' },
];

const WORKFLOW_CHAIN_PATHS = [
  '/voice-intake',
  '/work-allocation',
  '/order-progress',
  '/order-progress',
  '/payout-summary',
  '/member-audio',
];

export function WelcomePage() {
  const { language, setLanguage, loginDemo } = useAuth();
  const navigate = useNavigate();
  const copy = getCopy(language);
  const w = copy.welcome;

  const handleExploreDemo = async () => {
    try {
      await loginDemo('USR-LEADER-01');
    } catch {
      // handled gracefully by WorkflowScreenRoute
    }
    navigate('/voice-intake');
  };

  return (
    <WorkflowScreenLayout
      pageTitle={w.pageTitle}
      pageSubtitle={w.pageSubtitle}
    >
      <div className="space-y-8">
        {/* Welcome Top Banner Card */}
        <section className="bg-[#FFFCF7] rounded-3xl border border-[#075B62]/15 shadow-sm p-5 sm:p-8 space-y-6">
          {/* Header Row inside Welcome Page */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#075B62]/10">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#075B62] text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="font-display text-lg font-bold text-[#075B62]">{w.pageTitle}</div>
                <div className="text-xs text-[#777777]">
                  {w.pageSubtitle}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label htmlFor="welcome-lang" className="sr-only">
                {copy.common.languageSelection}
              </label>
              <select
                id="welcome-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="min-h-[42px] px-3 py-1.5 rounded-xl border border-[#075B62]/20 bg-[#FFF8EF] text-xs sm:text-sm font-semibold text-[#124D52]"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeLabel}
                  </option>
                ))}
              </select>
              <Link
                to="/login"
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#075B62]/25 bg-white text-xs sm:text-sm font-semibold text-[#124D52] hover:bg-[#E9E3F5]/50 inline-flex items-center transition-colors"
              >
                {copy.common.signInRegister}
              </Link>
            </div>
          </div>

          {/* Main Hero Section */}
          <div className="max-w-3xl space-y-4 py-2">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#124D52] leading-tight text-balance">
              {w.heroTitle}
            </h2>

            <p className="text-base sm:text-lg text-[#252525]/80 leading-relaxed">
              {w.heroSubtitle}
            </p>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
              <Link
                to="/voice-intake"
                className="min-h-[50px] px-6 py-3 rounded-2xl bg-[#075B62] text-white text-sm sm:text-base font-bold hover:bg-[#124D52] inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <span>{w.getStarted}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <button
                type="button"
                onClick={handleExploreDemo}
                className="min-h-[50px] px-6 py-3 rounded-2xl border-2 border-[#075B62] bg-white text-[#075B62] text-sm sm:text-base font-bold hover:bg-[#E9E3F5]/45 inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>{w.exploreDemo}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Feature Introduction (4 Clean Cards) */}
        <section className="space-y-3">
          <h3 className="font-display text-lg font-bold text-[#124D52]">{w.coreCapabilities}</h3>
          <div className="grid sm:grid-cols-2 gap-4">
            {w.features.map((card, idx) => {
              const meta = FEATURE_META[idx];
              const Icon = meta.icon;
              return (
                <Link
                  key={meta.to}
                  to={meta.to}
                  className="bg-[#FFFCF7] rounded-2xl border border-[#075B62]/15 p-5 hover:border-[#075B62] hover:shadow-sm transition-all flex items-start gap-4 group"
                >
                  <div
                    className={`w-12 h-12 rounded-2xl ${meta.bg} text-[#075B62] flex items-center justify-center shrink-0`}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <div className="font-display text-base font-bold text-[#124D52] group-hover:text-[#075B62] flex items-center justify-between gap-2">
                      <span>
                        {idx + 1}. {card.title}
                      </span>
                      <ArrowRight className="w-4 h-4 shrink-0 opacity-60 group-hover:opacity-100" />
                    </div>
                    <p className="text-sm text-[#777777] leading-relaxed">{card.description}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Workflow Introduction */}
        <section className="bg-[#FFFCF7] rounded-2xl border border-[#075B62]/15 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[#124D52]">
              {w.workflowTitle}
            </h3>
            <span className="text-xs font-medium text-[#8274A8]">
              {w.sampleOrderBadge}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {w.workflowChain.map((label, index) => (
              <div key={index} className="flex items-center gap-2">
                <Link
                  to={WORKFLOW_CHAIN_PATHS[index]}
                  className="px-3.5 py-2 rounded-xl bg-[#FFF8EF] border border-[#075B62]/18 text-xs sm:text-sm font-semibold text-[#124D52] hover:bg-[#075B62] hover:text-white transition-colors"
                >
                  {label}
                </Link>
                {index < w.workflowChain.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-[#8274A8] shrink-0" />
                )}
              </div>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-3 pt-2 text-xs text-[#777777]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#075B62] shrink-0" />
              <span>{w.bullet1}</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#075B62] shrink-0" />
              <span>{w.bullet2}</span>
            </div>
          </div>
        </section>
      </div>
    </WorkflowScreenLayout>
  );
}
