import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  Minus,
  Pencil,
  Play,
  Plus,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import { api, apiUrl } from '../lib/api.ts';
import type { AdminMatch, LiveRoom, PublicMatch, TickerConfig, UserProfile } from '../types.ts';
import { LiveRoomPanel } from './LiveRoomPanel.tsx';
import { OpponentCrest, TarajiCrest } from './TarajiLogo.tsx';
import { TickerBand } from './TickerBand.tsx';

interface LiveTvSectionProps {
  matches: PublicMatch[];
  ticker: TickerConfig;
  lives: LiveRoom[];
  user: UserProfile | null;
  onRefresh: () => Promise<void>;
  onTickerUpdated: (ticker: TickerConfig) => void;
  onOpenAuth: () => void;
  onHistoryRecorded: (itemType: 'news' | 'archive' | 'match', itemId: string, title: string) => void;
}

export function LiveTvSection({
  matches,
  ticker,
  lives,
  user,
  onRefresh,
  onTickerUpdated,
  onOpenAuth,
  onHistoryRecorded,
}: LiveTvSectionProps) {
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [adminMatches, setAdminMatches] = useState<AdminMatch[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMatch, setEditingMatch] = useState<AdminMatch | null>(null);

  const [opponent, setOpponent] = useState('');
  const [opponentLogoUrl, setOpponentLogoUrl] = useState('');
  const [opponentLogoFile, setOpponentLogoFile] = useState<File | null>(null);
  const [competition, setCompetition] = useState('');
  const [matchDate, setMatchDate] = useState(new Date().toISOString().slice(0, 10));
  const [matchTime, setMatchTime] = useState('20:00');
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [matchMinute, setMatchMinute] = useState("0'");
  const [matchPeriod, setMatchPeriod] = useState('À venir');
  const [sourceName, setSourceName] = useState<'Yassin TV' | 'Yalla Shoot' | 'Autre'>('Yassin TV');
  const [streamUrl, setStreamUrl] = useState('');
  const [isLive, setIsLive] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const isAdmin = user?.role === 'ADMIN';

  useEffect(() => {
    if (isAdmin) {
      api
        .getAdminMatches()
        .then((res) => setAdminMatches(res.matches))
        .catch(() => setAdminMatches([]));
    } else {
      setAdminMatches([]);
    }
  }, [isAdmin, matches.length]);

  const activeMatch = matches.find((m) => m.id === activeMatchId) || null;
  const featuredLiveMatch =
    activeMatch || matches.find((m) => m.isLive) || matches[0] || null;

  const handleWatchMatch = (match: PublicMatch) => {
    setActiveMatchId(match.id);
    if (user) {
      onHistoryRecorded('match', match.id, `EST vs ${match.opponent}`);
    }
  };

  const openCreateModal = () => {
    setEditingMatch(null);
    setOpponent('');
    setOpponentLogoUrl('');
    setOpponentLogoFile(null);
    setCompetition('');
    setMatchDate(new Date().toISOString().slice(0, 10));
    setMatchTime('20:00');
    setHomeScore(0);
    setAwayScore(0);
    setMatchMinute("0'");
    setMatchPeriod('À venir');
    setSourceName('Yassin TV');
    setStreamUrl('');
    setIsLive(false);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (publicMatch: PublicMatch) => {
    const full = adminMatches.find((m) => m.id === publicMatch.id);
    setEditingMatch(
      full || {
        ...publicMatch,
        streamUrl: '',
      }
    );
    setOpponent(publicMatch.opponent);
    setOpponentLogoUrl(publicMatch.opponentLogoUrl || '');
    setOpponentLogoFile(null);
    setCompetition(publicMatch.competition);
    setMatchDate(publicMatch.matchDate);
    setMatchTime(publicMatch.matchTime);
    setHomeScore(publicMatch.homeScore);
    setAwayScore(publicMatch.awayScore);
    setMatchMinute(publicMatch.matchMinute);
    setMatchPeriod(publicMatch.matchPeriod);
    setSourceName(publicMatch.sourceName);
    setStreamUrl(full?.streamUrl || '');
    setIsLive(publicMatch.isLive);
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveMatch = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('opponent', opponent);
      fd.append('opponentLogoUrl', opponentLogoUrl);
      if (opponentLogoFile) fd.append('opponentLogoFile', opponentLogoFile);
      fd.append('competition', competition);
      fd.append('matchDate', matchDate);
      fd.append('matchTime', matchTime);
      fd.append('homeScore', String(homeScore));
      fd.append('awayScore', String(awayScore));
      fd.append('matchMinute', matchMinute);
      fd.append('matchPeriod', matchPeriod);
      fd.append('sourceName', sourceName);
      fd.append('streamUrl', streamUrl);
      fd.append('isLive', String(isLive));

      if (editingMatch) {
        await api.updateMatch(editingMatch.id, fd);
      } else {
        await api.createMatch(fd);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickScorePatch = async (
    match: PublicMatch,
    patch: Partial<{
      homeScore: number;
      awayScore: number;
      matchMinute: string;
      matchPeriod: string;
      isLive: boolean;
    }>
  ) => {
    try {
      await api.patchMatchScore(match.id, patch);
    } catch {
      // handled silently
    }
  };

  const handleDeleteMatch = async (id: string) => {
    try {
      await api.deleteMatch(id);
      if (activeMatchId === id) setActiveMatchId(null);
      await onRefresh();
    } catch {
      // ignore
    }
  };

  return (
    <section className="py-14 lg:py-20 bg-neutral-950 border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <p className="text-xs font-extrabold tracking-widest text-[#FFD700] mb-2">
              Chaîne TARAJI · Résultats instantanés &amp; Salons Live
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-black text-white tracking-tight">
              Matchs, Direct &amp; Scores Synchronisés
            </h2>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-extrabold bg-[#E30613] text-white rounded-md hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Créer un match / flux</span>
            </button>
          )}
        </div>

        {/* Live Match Scoreboard Banner (when at least 1 match exists) */}
        {featuredLiveMatch && (
          <div className="mb-8 p-6 sm:p-8 bg-gradient-to-br from-black via-neutral-950 to-[#180305] border-2 border-[#FFD700]/60 rounded-xl shadow-[0_0_32px_rgba(255,215,0,0.1)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-6 text-xs font-extrabold">
              <span className="text-[#FFD700]">{featuredLiveMatch.competition}</span>
              <span className="text-neutral-300 tabular-nums">
                {featuredLiveMatch.matchDate} · {featuredLiveMatch.matchTime} ·{' '}
                <span className={featuredLiveMatch.isLive ? 'text-[#E30613]' : 'text-[#FFD700]'}>
                  {featuredLiveMatch.isLive ? 'EN DIRECT' : featuredLiveMatch.matchPeriod}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-11 items-center gap-6 text-center">
              {/* Automatic TARAJI Club Identity */}
              <div className="md:col-span-4 flex flex-col items-center gap-3">
                <TarajiCrest size={72} />
                <div>
                  <div className="font-display text-2xl sm:text-3xl font-black text-[#FFD700]">
                    Espérance de Tunis
                  </div>
                  <div className="text-xs font-bold text-neutral-400">Sang &amp; Or · Domicile</div>
                </div>
              </div>

              {/* Real-time Score & Minute */}
              <div className="md:col-span-3 flex flex-col items-center justify-center">
                <div className="px-6 py-3 bg-black border border-white/15 rounded-lg">
                  <div className="font-display text-5xl sm:text-6xl font-black text-white tabular-nums tracking-wider">
                    <span className="text-[#FFD700]">{featuredLiveMatch.homeScore}</span>
                    <span className="mx-3 text-neutral-500">-</span>
                    <span>{featuredLiveMatch.awayScore}</span>
                  </div>
                </div>
                <div className="mt-2.5 inline-flex items-center gap-1.5 text-sm font-extrabold text-[#E30613] tabular-nums">
                  <Clock className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {featuredLiveMatch.matchMinute} · {featuredLiveMatch.matchPeriod}
                  </span>
                </div>
              </div>

              {/* Opponent Club Identity */}
              <div className="md:col-span-4 flex flex-col items-center gap-3">
                <OpponentCrest
                  logoUrl={featuredLiveMatch.opponentLogoUrl}
                  opponentName={featuredLiveMatch.opponent}
                  size={72}
                />
                <div>
                  <div className="font-display text-2xl sm:text-3xl font-black text-white">
                    {featuredLiveMatch.opponent}
                  </div>
                  <div className="text-xs font-bold text-neutral-400">Équipe adverse</div>
                </div>
              </div>
            </div>

            {/* Admin Instant Scoreboard Sync Bar */}
            {isAdmin && (
              <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-center gap-4">
                <div className="flex items-center gap-2 bg-black border border-white/15 rounded-md px-3 py-1.5">
                  <span className="text-xs font-extrabold text-[#FFD700]">EST</span>
                  <button
                    type="button"
                    onClick={() =>
                      handleQuickScorePatch(featuredLiveMatch, {
                        homeScore: Math.max(0, featuredLiveMatch.homeScore - 1),
                      })
                    }
                    className="p-1 text-neutral-300 hover:text-white cursor-pointer"
                    aria-label="Retirer un but à l'EST"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleQuickScorePatch(featuredLiveMatch, {
                        homeScore: featuredLiveMatch.homeScore + 1,
                      })
                    }
                    className="p-1 text-[#FFD700] hover:text-yellow-300 cursor-pointer"
                    aria-label="Ajouter un but à l'EST"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2 bg-black border border-white/15 rounded-md px-3 py-1.5">
                  <span className="text-xs font-extrabold text-white">
                    {featuredLiveMatch.opponent}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleQuickScorePatch(featuredLiveMatch, {
                        awayScore: Math.max(0, featuredLiveMatch.awayScore - 1),
                      })
                    }
                    className="p-1 text-neutral-300 hover:text-white cursor-pointer"
                    aria-label="Retirer un but à l'adversaire"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleQuickScorePatch(featuredLiveMatch, {
                        awayScore: featuredLiveMatch.awayScore + 1,
                      })
                    }
                    className="p-1 text-[#FFD700] hover:text-yellow-300 cursor-pointer"
                    aria-label="Ajouter un but à l'adversaire"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <input
                  type="text"
                  aria-label="Minute du match"
                  value={featuredLiveMatch.matchMinute}
                  onChange={(e) =>
                    handleQuickScorePatch(featuredLiveMatch, { matchMinute: e.target.value })
                  }
                  className="w-20 px-2.5 py-1.5 bg-black border border-white/15 rounded-md text-xs font-extrabold text-white text-center tabular-nums"
                />

                <select
                  aria-label="Période du match"
                  value={featuredLiveMatch.matchPeriod}
                  onChange={(e) =>
                    handleQuickScorePatch(featuredLiveMatch, { matchPeriod: e.target.value })
                  }
                  className="px-3 py-1.5 bg-black border border-white/15 rounded-md text-xs font-extrabold text-white"
                >
                  <option value="À venir">À venir</option>
                  <option value="1ère mi-temps">1ère mi-temps</option>
                  <option value="Mi-temps">Mi-temps</option>
                  <option value="2ème mi-temps">2ème mi-temps</option>
                  <option value="Prolongation">Prolongation</option>
                  <option value="Terminé">Terminé</option>
                </select>

                <button
                  type="button"
                  onClick={() =>
                    handleQuickScorePatch(featuredLiveMatch, { isLive: !featuredLiveMatch.isLive })
                  }
                  className={`px-3.5 py-1.5 text-xs font-extrabold rounded-md cursor-pointer ${
                    featuredLiveMatch.isLive
                      ? 'bg-[#E30613] text-white'
                      : 'bg-neutral-800 text-neutral-200'
                  }`}
                >
                  {featuredLiveMatch.isLive ? 'Statut : EN DIRECT' : 'Passer EN DIRECT'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Third-party stream disclaimer */}
        <div className="flex items-start gap-3 p-4 mb-6 bg-black border border-[#FFD700]/35 rounded-lg text-xs sm:text-sm text-neutral-200 font-medium">
          <AlertTriangle className="w-5 h-5 text-[#FFD700] shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            <strong className="font-extrabold text-white">Avertissement :</strong> Les flux vidéo
            de la Chaîne TARAJI proviennent de sources tierces externes (Yassin TV, Yalla Shoot).
            Les liens de diffusion sont gérés côté serveur et TARAJI n&apos;héberge aucun flux
            vidéo directement.
          </p>
        </div>

        {/* Active Video Player Frame */}
        <div className="mb-3 bg-black border-2 border-white/15 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-neutral-950">
            <div className="flex items-center gap-2.5 text-sm font-extrabold text-white">
              <Tv className="w-4 h-4 text-[#E30613]" aria-hidden="true" />
              <span>
                {activeMatch
                  ? `EST vs ${activeMatch.opponent} · ${activeMatch.sourceName}`
                  : 'Lecteur Chaîne TARAJI'}
              </span>
            </div>
            {activeMatch && (
              <button
                type="button"
                onClick={() => setActiveMatchId(null)}
                className="text-xs font-extrabold text-neutral-400 hover:text-white cursor-pointer"
              >
                Fermer le flux
              </button>
            )}
          </div>

          {activeMatch ? (
            <div className="aspect-video w-full bg-black">
              <iframe
                key={activeMatch.id}
                src={apiUrl(`/api/matches/${encodeURIComponent(activeMatch.id)}/embed`)}
                title={`Diffusion EST vs ${activeMatch.opponent}`}
                allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          ) : (
            <div className="aspect-[16/7] min-h-[240px] flex flex-col items-center justify-center p-8 text-center bg-gradient-to-b from-neutral-950 to-black">
              <TarajiCrest size={56} />
              <p className="font-display text-2xl font-black text-white mt-3 mb-1">
                Chaîne TARAJI en direct
              </p>
              <p className="text-sm text-neutral-400 max-w-md font-medium">
                {matches.length > 0
                  ? 'Cliquez sur « Regarder en direct » sur une rencontre ci-dessous pour lancer le lecteur.'
                  : 'Aucun match programmé pour le moment. Seul l’administrateur publie le programme et les liens de diffusion.'}
              </p>
            </div>
          )}
        </div>

        {/* Default Scrolling Ticker Band directly below Live Player */}
        <TickerBand ticker={ticker} isAdmin={isAdmin} onUpdated={onTickerUpdated} />

        {/* Match Schedule */}
        <div>
          <h3 className="font-display text-2xl sm:text-3xl font-black text-white mb-4">
            Programme des matchs &amp; Résultats
          </h3>

          {matches.length === 0 ? (
            <div className="p-10 bg-black border border-white/10 rounded-lg text-center">
              <Calendar className="w-8 h-8 text-[#FFD700] mx-auto mb-3" aria-hidden="true" />
              <p className="font-display text-xl font-extrabold text-white mb-1">
                Aucun match programmé pour le moment
              </p>
              <p className="text-sm text-neutral-400">
                {isAdmin
                  ? 'Cliquez sur « Créer un match / flux » pour ajouter le prochain match avec le logo de l’adversaire et le score synchronisé.'
                  : 'Le calendrier des rencontres sera publié prochainement par l’administrateur.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/10 bg-black border border-white/15 rounded-lg">
              {matches.map((match) => (
                <div
                  key={match.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2 shrink-0">
                      <TarajiCrest size={42} />
                      <span className="font-display text-2xl font-black text-[#FFD700] tabular-nums px-2">
                        {match.homeScore} - {match.awayScore}
                      </span>
                      <OpponentCrest
                        logoUrl={match.opponentLogoUrl}
                        opponentName={match.opponent}
                        size={42}
                      />
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400 tabular-nums font-bold">
                        <span className="text-[#FFD700]">{match.competition}</span>
                        <span aria-hidden="true">·</span>
                        <span>{match.matchDate}</span>
                        <span aria-hidden="true">·</span>
                        <span>{match.matchTime}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {match.matchMinute} ({match.matchPeriod})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Source : {match.sourceName}</span>
                        {match.isLive && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#E30613] font-black">EN DIRECT</span>
                          </>
                        )}
                      </div>
                      <h4 className="font-display text-xl sm:text-2xl font-black text-white truncate">
                        Espérance de Tunis vs {match.opponent}
                      </h4>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(match)}
                          aria-label="Modifier le match"
                          className="p-2 text-neutral-300 hover:text-[#FFD700] border border-white/15 rounded-md cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMatch(match.id)}
                          aria-label="Supprimer le match"
                          className="p-2 text-neutral-300 hover:text-[#E30613] border border-white/15 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleWatchMatch(match)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-extrabold bg-[#E30613] text-white rounded-md hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="w-4 h-4" fill="currentColor" aria-hidden="true" />
                      <span>Regarder en direct</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Real-time Audio & Ambiance Live Rooms */}
        <LiveRoomPanel
          lives={lives}
          user={user}
          onRefresh={onRefresh}
          onOpenAuth={onOpenAuth}
        />
      </div>

      {/* Admin Match & Stream Link Modal */}
      {modalOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-neutral-950 border border-[#FFD700]/40 rounded-lg p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6">
              <h3 className="font-display text-2xl font-black text-white">
                {editingMatch ? 'Modifier le match & score' : 'Créer un match TARAJI'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-3 p-3 mb-5 bg-black border border-white/10 rounded-md">
              <TarajiCrest size={40} />
              <div className="text-xs font-bold text-neutral-300">
                Le logo officiel de l&apos;<strong className="text-[#FFD700]">Espérance de Tunis</strong>{' '}
                est appliqué automatiquement sur chaque rencontre.
              </div>
            </div>

            <form onSubmit={handleSaveMatch} className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-neutral-200 mb-1">
                  Équipe adverse
                </label>
                <input
                  type="text"
                  required
                  value={opponent}
                  onChange={(e) => setOpponent(e.target.value)}
                  placeholder="Ex. Al Ahly / Club Africain"
                  className="w-full px-3.5 py-2.5 bg-black border border-white/20 rounded-md text-sm font-bold text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-neutral-200 mb-1">
                    Importer logo adverse
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setOpponentLogoFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-neutral-300 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-extrabold file:bg-[#FFD700] file:text-black"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-neutral-200 mb-1">
                    Ou URL du logo adverse
                  </label>
                  <input
                    type="url"
                    value={opponentLogoUrl}
                    onChange={(e) => setOpponentLogoUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2 bg-black border border-white/20 rounded-md text-sm text-white focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-neutral-200 mb-1">
                  Compétition
                </label>
                <input
                  type="text"
                  required
                  value={competition}
                  onChange={(e) => setCompetition(e.target.value)}
                  placeholder="Ex. Ligue des Champions CAF"
                  className="w-full px-3.5 py-2.5 bg-black border border-white/20 rounded-md text-sm font-bold text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-neutral-200 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={matchDate}
                    onChange={(e) => setMatchDate(e.target.value)}
                    className="w-full px-2.5 py-2 bg-black border border-white/20 rounded-md text-xs font-bold text-white focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-neutral-200 mb-1">Heure</label>
                  <input
                    type="time"
                    required
                    value={matchTime}
                    onChange={(e) => setMatchTime(e.target.value)}
                    className="w-full px-2.5 py-2 bg-black border border-white/20 rounded-md text-xs font-bold text-white focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-[#FFD700] mb-1">
                    Score EST
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={homeScore}
                    onChange={(e) => setHomeScore(Number(e.target.value))}
                    className="w-full px-2.5 py-2 bg-black border border-white/20 rounded-md text-sm font-black text-white focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-neutral-200 mb-1">
                    Score Adv.
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={awayScore}
                    onChange={(e) => setAwayScore(Number(e.target.value))}
                    className="w-full px-2.5 py-2 bg-black border border-white/20 rounded-md text-sm font-black text-white focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-neutral-200 mb-1">
                    Minute / Temps
                  </label>
                  <input
                    type="text"
                    value={matchMinute}
                    onChange={(e) => setMatchMinute(e.target.value)}
                    placeholder="45+2'"
                    className="w-full px-3 py-2 bg-black border border-white/20 rounded-md text-sm font-bold text-white focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-neutral-200 mb-1">
                    Période
                  </label>
                  <select
                    value={matchPeriod}
                    onChange={(e) => setMatchPeriod(e.target.value)}
                    className="w-full px-3 py-2 bg-black border border-white/20 rounded-md text-sm font-bold text-white focus:outline-none focus:border-[#FFD700]"
                  >
                    <option value="À venir">À venir</option>
                    <option value="1ère mi-temps">1ère mi-temps</option>
                    <option value="Mi-temps">Mi-temps</option>
                    <option value="2ème mi-temps">2ème mi-temps</option>
                    <option value="Prolongation">Prolongation</option>
                    <option value="Terminé">Terminé</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-neutral-200 mb-1">
                    Source TV
                  </label>
                  <select
                    value={sourceName}
                    onChange={(e) =>
                      setSourceName(e.target.value as 'Yassin TV' | 'Yalla Shoot' | 'Autre')
                    }
                    className="w-full px-3 py-2 bg-black border border-white/20 rounded-md text-sm font-bold text-white focus:outline-none focus:border-[#FFD700]"
                  >
                    <option value="Yassin TV">Yassin TV</option>
                    <option value="Yalla Shoot">Yalla Shoot</option>
                    <option value="Autre">Autre source</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-neutral-200 mb-1">
                  Lien de diffusion (stocké côté serveur uniquement)
                </label>
                <input
                  type="url"
                  value={streamUrl}
                  onChange={(e) => setStreamUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 bg-black border border-white/20 rounded-md text-sm text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm font-extrabold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={isLive}
                  onChange={(e) => setIsLive(e.target.checked)}
                  className="w-4 h-4 accent-[#E30613]"
                />
                <span>Marquer comme EN DIRECT</span>
              </label>

              {formError && <p className="text-sm font-bold text-red-400">{formError}</p>}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-bold text-neutral-300 border border-white/15 rounded-md cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-extrabold bg-[#E30613] text-white rounded-md hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Synchronisation...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
