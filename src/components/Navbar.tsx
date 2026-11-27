import { useState } from 'react';
import { Menu, User, X } from 'lucide-react';
import type { NavSection, UserProfile } from '../types.ts';

interface NavbarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  user: UserProfile | null;
  onOpenAuth: () => void;
}

const NAV_ITEMS: { id: NavSection; label: string }[] = [
  { id: 'accueil', label: 'Accueil' },
  { id: 'actualites', label: 'Actualités' },
  { id: 'matchs', label: 'Matchs & Diffusion' },
  { id: 'archives', label: 'Archives' },
  { id: 'communaute', label: 'Communauté' },
  { id: 'apropos', label: 'À propos' },
];

export function Navbar({ activeSection, onNavigate, user, onOpenAuth }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (id: NavSection) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-black/95 backdrop-blur-md border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('accueil')}
          className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] rounded-sm cursor-pointer"
        >
          <span className="text-[#FFD700]">TA</span>
          <span className="text-[#E30613]">RA</span>
          <span className="text-white">JI</span>
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Navigation principale"
          className="hidden lg:flex items-center gap-6 text-sm font-bold"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] rounded-sm ${
                  isActive ? 'text-[#FFD700]' : 'text-neutral-300 hover:text-white'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 -bottom-0.5 h-0.5 transition-opacity duration-150 ${
                    isActive ? 'bg-[#E30613] opacity-100' : 'bg-[#FFD700] opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action + mobile menu trigger */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => handleSelect('communaute')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold bg-[#FFD700] text-black rounded-md hover:bg-yellow-300 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <User className="w-4 h-4" aria-hidden="true" />
              <span className="max-w-[130px] truncate">{user.name}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 text-sm font-bold bg-[#E30613] text-white rounded-md hover:bg-red-700 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
            >
              Connexion
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            className="lg:hidden p-2 text-neutral-300 hover:text-white rounded-md border border-white/15 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <nav
          aria-label="Navigation mobile"
          className="lg:hidden border-t border-white/10 bg-black px-4 py-3 space-y-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`block w-full text-left px-3 py-2.5 text-sm font-bold rounded-md transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-neutral-900 text-[#FFD700]'
                    : 'text-neutral-300 hover:bg-neutral-900/60 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
