import type { NavSection } from '../types.ts';

interface FooterProps {
  onNavigate: (section: NavSection) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="bg-black border-t border-white/10 text-neutral-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pb-10 border-b border-white/10">
          <div>
            <div className="font-display text-3xl font-extrabold tracking-tight mb-3">
              <span className="text-[#FFD700]">TA</span>
              <span className="text-[#E30613]">RA</span>
              <span className="text-white">JI</span>
            </div>
            <p className="text-sm text-neutral-400 leading-relaxed max-w-sm">
              Espérance Sportive de Tunis — Doyen des clubs tunisiens fondé en 1919 à Bab Souika.
              Pour toujours Taraji.
            </p>
          </div>

          <div>
            <h3 className="font-display text-base font-bold text-white mb-3">Navigation</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('accueil')}
                  className="hover:text-[#FFD700] transition-colors cursor-pointer"
                >
                  Accueil
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('actualites')}
                  className="hover:text-[#FFD700] transition-colors cursor-pointer"
                >
                  Actualités
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('matchs')}
                  className="hover:text-[#FFD700] transition-colors cursor-pointer"
                >
                  Matchs & Diffusion
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('archives')}
                  className="hover:text-[#FFD700] transition-colors cursor-pointer"
                >
                  Archives
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('communaute')}
                  className="hover:text-[#FFD700] transition-colors cursor-pointer"
                >
                  Communauté
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('apropos')}
                  className="hover:text-[#FFD700] transition-colors cursor-pointer"
                >
                  À propos
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-base font-bold text-white mb-3">Réseaux officiels</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <a
                  href="https://www.est.org.tn"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#FFD700] transition-colors"
                >
                  Site institutionnel EST
                </a>
              </li>
              <li>
                <a
                  href="https://www.facebook.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#FFD700] transition-colors"
                >
                  Facebook Officiel
                </a>
              </li>
              <li>
                <a
                  href="https://www.instagram.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#FFD700] transition-colors"
                >
                  Instagram Sang & Or
                </a>
              </li>
              <li>
                <a
                  href="https://www.youtube.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#FFD700] transition-colors"
                >
                  YouTube Taraji
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-neutral-500">
          <p>© {new Date().getFullYear()} TARAJI — Espérance Sportive de Tunis. Tous droits réservés.</p>
          <p>Noir · Jaune · Rouge</p>
        </div>
      </div>
    </footer>
  );
}
