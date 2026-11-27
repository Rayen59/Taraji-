import { ArrowRight, Radio, Tv, Users } from 'lucide-react';
import type { NavSection, PlatformStats } from '../types.ts';
import { SmartImage } from './SmartImage.tsx';
import { TarajiCrest } from './TarajiLogo.tsx';

interface HeroSectionProps {
  stats: PlatformStats;
  onNavigate: (section: NavSection) => void;
}

export function HeroSection({ stats, onNavigate }: HeroSectionProps) {
  return (
    <section className="relative border-b border-white/15 bg-black overflow-hidden">
      <div className="relative min-h-[540px] lg:min-h-[600px] flex items-end">
        <SmartImage
          src="/src/assets/images/hero_taraji_stadium_clean_1795780764574.jpg"
          alt="Supporters de l'Espérance Sportive de Tunis en jaune, rouge et noir dans le stade"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black via-black/75 to-black/35"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/45 to-transparent"
        />

        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="max-w-2xl">
            <div className="flex items-center gap-3 mb-4">
              <TarajiCrest size={48} />
              <p className="text-xs sm:text-sm font-extrabold tracking-widest text-[#FFD700]">
                Espérance Sportive de Tunis · Sang et Or depuis 1919
              </p>
            </div>
            <h1
              className="font-display font-black tracking-tight text-white leading-[1.0] mb-5"
              style={{
                fontSize: 'clamp(2.9rem, 6vw, 5rem)',
                textWrap: 'balance',
              }}
            >
              Pour toujours Taraji <span aria-hidden="true">⚫🟡🔴</span>
            </h1>
            <p className="text-base sm:text-lg font-bold text-neutral-100 leading-relaxed mb-8 max-w-xl">
              Plateforme temps réel de l&apos;Espérance Sportive de Tunis : Chaîne TARAJI,
              résultats synchronisés à la seconde, salons vocaux en direct et archives officielles.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('matchs')}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 text-sm sm:text-base font-extrabold bg-[#E30613] text-white rounded-md hover:bg-red-700 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_0_24px_rgba(227,6,19,0.4)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
              >
                <Tv className="w-4 h-4" aria-hidden="true" />
                <span>Chaîne TARAJI &amp; Live</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('actualites')}
                className="inline-flex items-center gap-2 px-5 py-3.5 text-sm sm:text-base font-extrabold text-[#FFD700] border-2 border-[#FFD700]/60 bg-black/70 rounded-md hover:bg-[#FFD700] hover:text-black transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>Actualités du club</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Live Metrics Strip */}
      <div className="bg-neutral-950 border-t border-[#FFD700]/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-[#FFD700] shrink-0" aria-hidden="true" />
            <div>
              <div className="font-display text-2xl sm:text-3xl font-black text-white tabular-nums">
                {stats.memberCount}{' '}
                <span className="text-base font-extrabold text-[#FFD700]">
                  {stats.memberCount > 1 ? 'membres Taraji' : 'membre Taraji'}
                </span>
              </div>
              <div className="text-xs font-bold text-neutral-400">Supporters inscrits</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Radio className="w-5 h-5 text-[#E30613] shrink-0" aria-hidden="true" />
            <div>
              <div className="font-display text-2xl sm:text-3xl font-black text-white tabular-nums">
                {stats.liveCount}
              </div>
              <div className="text-xs font-bold text-neutral-400">Salons Live en direct</div>
            </div>
          </div>

          <div>
            <div className="font-display text-2xl sm:text-3xl font-black text-white tabular-nums">
              {stats.matchCount}
            </div>
            <div className="text-xs font-bold text-neutral-400">Matchs programmés</div>
          </div>

          <div>
            <div className="font-display text-2xl sm:text-3xl font-black text-white tabular-nums">
              {stats.newsCount}
            </div>
            <div className="text-xs font-bold text-neutral-400">Actualités officielles</div>
          </div>
        </div>
      </div>
    </section>
  );
}
