import { Link } from 'react-router-dom';
import {
  Mic,
  ShieldCheck,
  Volume2,
  ArrowRight,
  Cpu,
  AlertCircle,
} from 'lucide-react';
import { WorkflowScreenLayout } from '../components/WorkflowScreenLayout';
import { useAuth } from '../context/AuthContext';
import { getCopy } from '../i18n/translations';

const CARD_ICONS = [Mic, ShieldCheck, Volume2, Cpu];

export function HelpSupportPage() {
  const { language } = useAuth();
  const h = getCopy(language).help;

  return (
    <WorkflowScreenLayout
      pageTitle={h.pageTitle}
      pageSubtitle={h.pageSubtitle}
    >
      <div className="space-y-6">
        <section className="bg-[#FFFCF7] rounded-3xl border border-[#075B62]/15 p-5 sm:p-7 space-y-4">
          <h2 className="font-display text-xl font-bold text-[#124D52]">
            {h.howToTitle}
          </h2>
          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            {h.cards.map((card, idx) => {
              const Icon = CARD_ICONS[idx];
              return (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-[#FFF8EF] border border-[#075B62]/12 space-y-1.5"
                >
                  <div className="flex items-center gap-2 font-bold text-[#124D52]">
                    <Icon className="w-4 h-4 text-[#075B62]" />
                    <span>{card.title}</span>
                  </div>
                  <p className="text-xs text-[#777777] leading-relaxed">{card.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-[#E9E3F5]/45 rounded-2xl border border-[#8274A8]/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#8274A8] shrink-0 mt-0.5" />
            <div>
              <div className="font-display text-sm font-bold text-[#124D52]">
                {h.demoCredsTitle}
              </div>
              <p className="text-xs text-[#777777] mt-0.5">
                {h.demoCredsDesc}
              </p>
            </div>
          </div>
          <Link
            to="/login"
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#075B62] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            <span>{h.openRoleSwitcher}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </section>
      </div>
    </WorkflowScreenLayout>
  );
}
