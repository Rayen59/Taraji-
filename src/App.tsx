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

const DEFAULT_TICKER: TickerConfig = {
  enabled: true,
  text: "Pour toujours Taraji ⚫🟡🔴 · Bienvenue sur le direct officiel de l'Espérance Sportive de Tunis · Sang et Or depuis 1919",
  speedSeconds: 20,
  direction: 'left',
};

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
  const [ticker, setTicker] = useState<TickerConfig>(DEFAULT_TICKER);
  const [archives, setArchives] = useState<ArchiveItem[]>([]);
  const [communityFeed, setCommunityFeed] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAllData = useCallback(async () => {
    try {
      const results = await Promise.allSettled([
        api.getStats(),
        api.getNews(),
        api.getMatches(),
        api.getLives(),
        api.getTicker(),
        api.getArchives(),
        api.getCommunityFeed(),
      ]);

      const [statsRes, newsRes, matchesRes, livesRes, tickerRes, archivesRes, feedRes] = results;

      if (statsRes.status === 'fulfilled' && statsRes.value && typeof statsRes.value.memberCount === 'number') {
        const next = statsRes.value;
        setStats((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      }
      if (newsRes.status === 'fulfilled' && Array.isArray(newsRes.value?.articles)) {
        const next = newsRes.value.articles;
        setArticles((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      }
      if (matchesRes.status === 'fulfilled' && Array.isArray(matchesRes.value?.matches)) {
        const next = matchesRes.value.matches;
        setMatches((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      }
      if (livesRes.status === 'fulfilled' && Array.isArray(livesRes.value?.lives)) {
        const next = livesRes.value.lives;
        setLives((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      }
      if (tickerRes.status === 'fulfilled' && tickerRes.value?.ticker && typeof tickerRes.value.ticker.text === 'string') {
        const next = tickerRes.value.ticker;
        setTicker((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      }
      if (archivesRes.status === 'fulfilled' && Array.isArray(archivesRes.value?.archives)) {
        const next = archivesRes.value.archives;
        setArchives((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      }
      if (feedRes.status === 'fulfilled' && Array.isArray(feedRes.value?.feed)) {
        const next = feedRes.value.feed;
        setCommunityFeed((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      }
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
      if (data?.stats && typeof data.stats.memberCount === 'number') setStats(data.stats);
      if (Array.isArray(data?.matches)) setMatches(data.matches);
      if (data?.ticker && typeof data.ticker.text === 'string') setTicker(data.ticker);
      if (Array.isArray(data?.lives)) setLives(data.lives);
    });

    const offMatches = realtime.on('matches:updated', (payload) => {
      if (Array.isArray(payload)) {
        setMatches(payload as PublicMatch[]);
      }
    });

    const offTicker = realtime.on('ticker:updated', (payload) => {
      if (payload && typeof (payload as TickerConfig).text === 'string') {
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
      if (!data?.liveId || !Array.isArray(data.participants)) return;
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
      if (payload && typeof (payload as PlatformStats).memberCount === 'number') {
        setStats(payload as PlatformStats);
      }
    });

    const offNews = realtime.on('news:updated', () => {
      api
        .getNews()
        .then((res) => {
          if (Array.isArray(res?.articles)) setArticles(res.articles);
        })
        .catch(() => {});
    });

    const offArchives = realtime.on('archives:updated', () => {
      api
        .getArchives()
        .then((res) => {
          if (Array.isArray(res?.archives)) setArchives(res.archives);
        })
        .catch(() => {});
    });

    const offCommunity = realtime.on('community:updated', () => {
      api
        .getCommunityFeed()
        .then((res) => {
          if (Array.isArray(res?.feed)) setCommunityFeed(res.feed);
        })
        .catch(() => {});
    });

    const offPoll = realtime.on('ws:poll', () => {
      loadAllData();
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
      offPoll();
    };
  }, [loadAllData]);

  useEffect(() => {
    api
      .me()
      .then((res) => setUser(res?.user ?? null))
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
    setUser(loggedUser ?? null);
    if (typeof memberCount === 'number') {
      setStats((prev) => ({ ...prev, memberCount }));
    }
    await loadAllData();
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setUser(null);
    await loadAllData();
  };

  const handleFavoriteChanged = (favorites: UserProfile['favorites']) => {
    setUser((prev) => (prev ? { ...prev, favorites: Array.isArray(favorites) ? favorites : [] } : null));
  };

  const handleHistoryRecorded = (
    itemType: 'news' | 'archive' | 'match',
    itemId: string,
    title: string
  ) => {
    api
      .recordHistory(itemType, itemId, title)
      .then((res) => {
        setUser((prev) =>
          prev ? { ...prev, history: Array.isArray(res?.history) ? res.history : [] } : null
        );
      })
      .catch(() => {});
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-black text-white">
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
