import { useCallback, useEffect, useState } from 'react';
import { AboutSection } from './components/AboutSection.tsx';
import { ArchivesSection } from './components/ArchivesSection.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { CommunitySection } from './components/CommunitySection.tsx';
import { Footer } from './components/Footer.tsx';
import { HeroSection } from './components/HeroSection.tsx';
import { LiveTvSection } from './components/LiveTvSection.tsx';
import { Navbar } from './components/Navbar.tsx';
import { NewsSection } from './components/NewsSection.tsx';
import { api } from './lib/api.ts';
import { realtime } from './lib/realtime.ts';
import type {
  ArchiveItem,
  CommentItem,
  LiveMessage,
  LiveParticipant,
  LiveRoom,
  NavSection,
  NewsArticle,
  PlatformStats,
  PublicMatch,
  TickerConfig,
  UserProfile,
} from './types.ts';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('accueil');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [stats, setStats] = useState<PlatformStats>({
    memberCount: 1,
    newsCount: 0,
    archiveCount: 0,
    matchCount: 0,
    liveCount: 0,
  });
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [matches, setMatches] = useState<PublicMatch[]>([]);
  const [lives, setLives] = useState<LiveRoom[]>([]);
  const [ticker, setTicker] = useState<TickerConfig>({
    enabled: true,
    text: "Pour toujours Taraji ⚫🟡🔴 · Bienvenue sur le direct officiel de l'Espérance Sportive de Tunis · Sang et Or depuis 1919",
    speedSeconds: 20,
    direction: 'left',
  });
  const [archives, setArchives] = useState<ArchiveItem[]>([]);
  const [communityFeed, setCommunityFeed] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAllData = useCallback(async () => {
    try {
      const [statsRes, newsRes, matchesRes, livesRes, tickerRes, archivesRes, feedRes] =
        await Promise.all([
          api.getStats(),
          api.getNews(),
          api.getMatches(),
          api.getLives(),
          api.getTicker(),
          api.getArchives(),
          api.getCommunityFeed(),
        ]);
      setStats(statsRes);
      setArticles(newsRes.articles);
      setMatches(matchesRes.matches);
      setLives(livesRes.lives);
      setTicker(tickerRes.ticker);
      setArchives(archivesRes.archives);
      setCommunityFeed(feedRes.feed);
    } catch {
      // keep existing state on transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    realtime.start();

    const offSync = realtime.on('state:sync', (payload) => {
      const data = payload as {
        stats?: PlatformStats;
        matches?: PublicMatch[];
        ticker?: TickerConfig;
        lives?: LiveRoom[];
      };
      if (data.stats) setStats(data.stats);
      if (data.matches) setMatches(data.matches);
      if (data.ticker) setTicker(data.ticker);
      if (data.lives) setLives(data.lives);
    });

    const offMatches = realtime.on('matches:updated', (payload) => {
      if (Array.isArray(payload)) {
        setMatches(payload as PublicMatch[]);
      }
    });

    const offTicker = realtime.on('ticker:updated', (payload) => {
      if (payload && typeof payload === 'object') {
        setTicker(payload as TickerConfig);
      }
    });

    const offLives = realtime.on('lives:updated', (payload) => {
      if (Array.isArray(payload)) {
        setLives(payload as LiveRoom[]);
      }
    });

    const offLiveParticipants = realtime.on('live:participants', (payload) => {
      const data = payload as { liveId?: string; participants?: LiveParticipant[] };
      if (!data.liveId || !Array.isArray(data.participants)) return;
      setLives((prev) =>
        prev.map((live) =>
          live.id === data.liveId ? { ...live, participants: data.participants! } : live
        )
      );
    });

    const offLiveChat = realtime.on('live:chat_message', (payload) => {
      const msg = payload as LiveMessage;
      if (!msg || !msg.liveId) return;
      setLives((prev) =>
        prev.map((live) => {
          if (live.id !== msg.liveId) return live;
          if (live.messages.some((m) => m.id === msg.id)) return live;
          return { ...live, messages: [...live.messages, msg].slice(-50) };
        })
      );
    });

    const offStats = realtime.on('stats:updated', (payload) => {
      if (payload && typeof payload === 'object') {
        setStats(payload as PlatformStats);
      }
    });

    const offNews = realtime.on('news:updated', () => {
      api.getNews().then((res) => setArticles(res.articles)).catch(() => {});
    });

    const offArchives = realtime.on('archives:updated', () => {
      api.getArchives().then((res) => setArchives(res.archives)).catch(() => {});
    });

    const offCommunity = realtime.on('community:updated', () => {
      api.getCommunityFeed().then((res) => setCommunityFeed(res.feed)).catch(() => {});
    });

    return () => {
      offSync();
      offMatches();
      offTicker();
      offLives();
      offLiveParticipants();
      offLiveChat();
      offStats();
      offNews();
      offArchives();
      offCommunity();
    };
  }, []);

  useEffect(() => {
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => {
        loadAllData();
      });
  }, [loadAllData]);

  const handleNavigate = (section: NavSection) => {
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthenticated = async (loggedUser: UserProfile, memberCount: number) => {
    setUser(loggedUser);
    setStats((prev) => ({ ...prev, memberCount }));
    await loadAllData();
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    await loadAllData();
  };

  const handleFavoriteChanged = (favorites: UserProfile['favorites']) => {
    setUser((prev) => (prev ? { ...prev, favorites } : null));
  };

  const handleHistoryRecorded = (
    itemType: 'news' | 'archive' | 'match',
    itemId: string,
    title: string
  ) => {
    api
      .recordHistory(itemType, itemId, title)
      .then((res) => {
        setUser((prev) => (prev ? { ...prev, history: res.history } : null));
      })
      .catch(() => {});
  };

  return (
    <div className="min-h-screen flex flex-col bg-black text-white">
      <Navbar
        activeSection={activeSection}
        onNavigate={handleNavigate}
        user={user}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <main className="flex-1">
        {loading ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 text-center">
            <p className="font-display text-2xl font-black text-[#FFD700]">
              Chargement de TARAJI...
            </p>
          </div>
        ) : (
          <>
            {activeSection === 'accueil' && (
              <>
                <HeroSection stats={stats} onNavigate={handleNavigate} />
                <LiveTvSection
                  matches={matches}
                  ticker={ticker}
                  lives={lives}
                  user={user}
                  onRefresh={loadAllData}
                  onTickerUpdated={setTicker}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onHistoryRecorded={handleHistoryRecorded}
                />
                <NewsSection
                  articles={articles}
                  user={user}
                  onRefresh={loadAllData}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onFavoriteChanged={handleFavoriteChanged}
                  onHistoryRecorded={handleHistoryRecorded}
                  compactPreview
                  onViewAll={() => handleNavigate('actualites')}
                />
              </>
            )}

            {activeSection === 'actualites' && (
              <NewsSection
                articles={articles}
                user={user}
                onRefresh={loadAllData}
                onOpenAuth={() => setAuthModalOpen(true)}
                onFavoriteChanged={handleFavoriteChanged}
                onHistoryRecorded={handleHistoryRecorded}
              />
            )}

            {activeSection === 'matchs' && (
              <LiveTvSection
                matches={matches}
                ticker={ticker}
                lives={lives}
                user={user}
                onRefresh={loadAllData}
                onTickerUpdated={setTicker}
                onOpenAuth={() => setAuthModalOpen(true)}
                onHistoryRecorded={handleHistoryRecorded}
              />
            )}

            {activeSection === 'archives' && (
              <ArchivesSection
                archives={archives}
                user={user}
                onRefresh={loadAllData}
                onOpenAuth={() => setAuthModalOpen(true)}
                onFavoriteChanged={handleFavoriteChanged}
                onHistoryRecorded={handleHistoryRecorded}
              />
            )}

            {activeSection === 'communaute' && (
              <CommunitySection
                memberCount={stats.memberCount}
                feed={communityFeed}
                user={user}
                articles={articles}
                archives={archives}
                onOpenAuth={() => setAuthModalOpen(true)}
                onLogout={handleLogout}
              />
            )}

            {activeSection === 'apropos' && <AboutSection />}
          </>
        )}
      </main>

      <Footer onNavigate={handleNavigate} />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
