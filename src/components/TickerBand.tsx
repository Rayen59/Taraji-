import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, SlidersHorizontal } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { TickerConfig } from '../types.ts';

interface TickerBandProps {
  ticker: TickerConfig;
  isAdmin: boolean;
  onUpdated: (ticker: TickerConfig) => void;
}

export function TickerBand({ ticker, isAdmin, onUpdated }: TickerBandProps) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(ticker.text);
  const [speedSeconds, setSpeedSeconds] = useState(ticker.speedSeconds);
  const [direction, setDirection] = useState<'left' | 'right'>(ticker.direction);
  const [enabled, setEnabled] = useState(ticker.enabled);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setText(ticker.text);
    setSpeedSeconds(ticker.speedSeconds);
    setDirection(ticker.direction);
    setEnabled(ticker.enabled);
  }, [ticker]);

  const handleToggleEnabled = async () => {
    setSaving(true);
    try {
      const res = await api.updateTicker({ enabled: !ticker.enabled });
      onUpdated(res.ticker);
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateTicker({
        enabled,
        text,
        speedSeconds,
        direction,
      });
      onUpdated(res.ticker);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  if (!ticker.enabled && !isAdmin) {
    return null;
  }

  return (
    <div className="mb-10 w-full max-w-full min-w-0 overflow-hidden">
      {/* Live Scrolling Ticker Band */}
      {ticker.enabled ? (
        <div className="relative w-full max-w-full min-w-0 flex items-center bg-black border-y-2 border-[#FFD700] overflow-hidden rounded-md shadow-[0_0_24px_rgba(255,215,0,0.12)]">
          <div className="z-10 shrink-0 px-4 py-2.5 bg-[#E30613] text-white font-display text-sm sm:text-base font-black tracking-wider">
            TARAJI DIRECT
          </div>

          <div
            className="flex-1 min-w-0 overflow-hidden whitespace-nowrap py-2.5"
            style={{ '--ticker-duration': `${ticker.speedSeconds}s` } as CSSProperties}
          >
            <div
              className={
                ticker.direction === 'right' ? 'ticker-track-right' : 'ticker-track-left'
              }
            >
              <span className="px-8 text-sm sm:text-base font-extrabold text-[#FFD700]">
                {ticker.text}
              </span>
              <span className="px-8 text-sm sm:text-base font-extrabold text-[#FFD700]" aria-hidden="true">
                {ticker.text}
              </span>
            </div>
          </div>
        </div>
      ) : (
        isAdmin && (
          <div className="px-4 py-2.5 bg-black border border-dashed border-white/20 rounded-md flex items-center justify-between text-xs font-bold text-neutral-400">
            <span>La bande défilante sous le live est actuellement désactivée.</span>
            <button
              type="button"
              onClick={handleToggleEnabled}
              disabled={saving}
              className="px-3 py-1 bg-[#FFD700] text-black rounded font-extrabold cursor-pointer"
            >
              Réactiver la bande
            </button>
          </div>
        )
      )}

      {/* Admin Controls for the Ticker Band */}
      {isAdmin && (
        <div className="mt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setEditing((prev) => !prev)}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-extrabold text-[#FFD700] bg-black border border-[#FFD700]/40 rounded-md hover:bg-[#FFD700] hover:text-black transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{editing ? 'Fermer les réglages de bande' : 'Modifier la bande du live'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleEnabled}
              disabled={saving}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold rounded-md border transition-colors cursor-pointer ${
                ticker.enabled
                  ? 'border-[#E30613]/60 text-red-300 hover:bg-[#E30613] hover:text-white'
                  : 'border-[#FFD700]/60 text-[#FFD700] hover:bg-[#FFD700] hover:text-black'
              }`}
            >
              {ticker.enabled ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Désactiver la bande</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Activer la bande</span>
                </>
              )}
            </button>
          </div>

          {editing && (
            <form
              onSubmit={handleSave}
              className="mt-3 p-4 bg-black border border-[#FFD700]/35 rounded-lg space-y-4"
            >
              <div>
                <label className="block text-xs font-extrabold text-neutral-200 mb-1.5">
                  Texte affiché sur la bande
                </label>
                <input
                  type="text"
                  required
                  maxLength={400}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="w-full px-3.5 py-2 bg-neutral-950 border border-white/20 rounded-md text-sm font-bold text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-neutral-200 mb-1.5">
                    Vitesse de défilement ({speedSeconds}s par cycle)
                  </label>
                  <input
                    type="range"
                    min={6}
                    max={45}
                    value={speedSeconds}
                    onChange={(e) => setSpeedSeconds(Number(e.target.value))}
                    className="w-full accent-[#FFD700]"
                  />
                  <div className="flex justify-between text-[11px] font-bold text-neutral-400 mt-1">
                    <span>Très rapide (6s)</span>
                    <span>Normal (20s)</span>
                    <span>Lent (45s)</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-neutral-200 mb-1.5">
                    Orientation du défilement
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDirection('left')}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-extrabold rounded-md border cursor-pointer ${
                        direction === 'left'
                          ? 'bg-[#FFD700] text-black border-[#FFD700]'
                          : 'bg-neutral-950 text-neutral-300 border-white/15'
                      }`}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Vers la gauche</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDirection('right')}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-extrabold rounded-md border cursor-pointer ${
                        direction === 'right'
                          ? 'bg-[#FFD700] text-black border-[#FFD700]'
                          : 'bg-neutral-950 text-neutral-300 border-white/15'
                      }`}
                    >
                      <span>Vers la droite</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="inline-flex items-center gap-2 text-xs font-extrabold text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[#FFD700]"
                  />
                  <span>Bande visible sous le live</span>
                </label>

                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-extrabold bg-[#E30613] text-white rounded-md hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Synchronisation...' : 'Appliquer en direct'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
