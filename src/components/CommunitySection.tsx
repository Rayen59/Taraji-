import { useState } from 'react';
import { Bookmark, History, LogOut, MessageSquare, ShieldCheck, User, Users } from 'lucide-react';
import type { ArchiveItem, CommentItem, NewsArticle, UserProfile } from '../types.ts';

interface CommunitySectionProps {
  memberCount: number;
  feed: CommentItem[];
  user: UserProfile | null;
  articles: NewsArticle[];
  archives: ArchiveItem[];
  onOpenAuth: () => void;
  onLogout: () => Promise<void>;
}

export function CommunitySection({
  memberCount,
  feed,
  user,
  articles,
  archives,
  onOpenAuth,
  onLogout,
}: CommunitySectionProps) {
  const [memberTab, setMemberTab] = useState<'profil' | 'favoris' | 'historique'>('profil');

  const resolveFavoriteTitle = (itemType: 'news' | 'archive', itemId: string) => {
    if (itemType === 'news') {
      return articles.find((a) => a.id === itemId)?.title || 'Article Taraji';
    }
    return archives.find((a) => a.id === itemId)?.title || 'Archive Taraji';
  };

  return (
    <section className="py-14 lg:py-20 bg-neutral-950 border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs font-bold tracking-widest text-[#FFD700] mb-2">
              Supporters Sang &amp; Or
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              Communauté &amp; Espace Membres
            </h2>
          </div>

          <div className="flex items-center gap-3 px-4 py-2.5 bg-black border border-white/10 rounded-md">
            <Users className="w-5 h-5 text-[#FFD700]" aria-hidden="true" />
            <span className="font-display text-xl font-extrabold text-white tabular-nums">
              {memberCount}{' '}
              <span className="text-sm font-bold text-[#FFD700]">
                {memberCount > 1 ? 'membres Taraji' : 'membre Taraji'}
              </span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Member Profile / Favorites / History */}
          <div className="lg:col-span-5 bg-black border border-white/10 rounded-lg p-6">
            {!user ? (
              <div className="py-8 text-center">
                <User className="w-9 h-9 text-[#FFD700] mx-auto mb-3" aria-hidden="true" />
                <h3 className="font-display text-2xl font-bold text-white mb-2">
                  Votre espace membre Taraji
                </h3>
                <p className="text-sm text-neutral-400 mb-6">
                  Connectez-vous ou créez un compte pour gérer vos favoris, consulter votre
                  historique de lecture et participer aux discussions.
                </p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-5 py-2.5 text-sm font-bold bg-[#E30613] text-white rounded-md hover:bg-red-700 transition-colors cursor-pointer"
                >
                  Connexion / Inscription
                </button>
              </div>
            ) : (
              <div>
                <div className="flex items-start justify-between gap-4 pb-5 border-b border-white/10 mb-5">
                  <div>
                    <h3 className="font-display text-2xl font-extrabold text-white">
                      {user.name}
                    </h3>
                    <p className="text-xs text-neutral-400 mt-0.5">{user.email}</p>
                    <p className="text-xs font-bold text-[#FFD700] mt-1 inline-flex items-center gap-1.5">
                      {user.role === 'ADMIN' && <ShieldCheck className="w-3.5 h-3.5" />}
                      <span>{user.role === 'ADMIN' ? 'Administrateur' : 'Membre Taraji'}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-neutral-300 border border-white/15 rounded-md hover:border-[#E30613] hover:text-white cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Déconnexion</span>
                  </button>
                </div>

                <div className="flex gap-1 p-1 bg-neutral-950 border border-white/10 rounded-md mb-5">
                  <button
                    type="button"
                    onClick={() => setMemberTab('profil')}
                    className={`flex-1 py-1.5 text-xs font-bold rounded cursor-pointer ${
                      memberTab === 'profil'
                        ? 'bg-[#FFD700] text-black'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    Profil
                  </button>
                  <button
                    type="button"
                    onClick={() => setMemberTab('favoris')}
                    className={`flex-1 py-1.5 text-xs font-bold rounded cursor-pointer ${
                      memberTab === 'favoris'
                        ? 'bg-[#FFD700] text-black'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    Favoris ({user.favorites.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMemberTab('historique')}
                    className={`flex-1 py-1.5 text-xs font-bold rounded cursor-pointer ${
                      memberTab === 'historique'
                        ? 'bg-[#FFD700] text-black'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    Historique
                  </button>
                </div>

                {memberTab === 'profil' && (
                  <dl className="space-y-3 text-sm">
                    <div className="flex justify-between py-2 border-b border-white/10">
                      <dt className="text-neutral-400">Nom</dt>
                      <dd className="font-bold text-white">{user.name}</dd>
                    </div>
                    <div className="flex justify-between py-2 border-b border-white/10">
                      <dt className="text-neutral-400">Rôle</dt>
                      <dd className="font-bold text-[#FFD700]">{user.role}</dd>
                    </div>
                    <div className="flex justify-between py-2 border-b border-white/10">
                      <dt className="text-neutral-400">Membre depuis</dt>
                      <dd className="text-neutral-200 tabular-nums">
                        {new Date(user.createdAt).toLocaleDateString('fr-FR')}
                      </dd>
                    </div>
                  </dl>
                )}

                {memberTab === 'favoris' && (
                  <div>
                    {user.favorites.length === 0 ? (
                      <div className="py-6 text-center text-sm text-neutral-500">
                        <Bookmark className="w-6 h-6 mx-auto mb-2 text-neutral-600" />
                        Aucun favori enregistré pour le moment.
                      </div>
                    ) : (
                      <ul className="space-y-2.5">
                        {user.favorites.map((fav) => (
                          <li
                            key={`${fav.itemType}-${fav.itemId}`}
                            className="p-3 bg-neutral-950 border border-white/10 rounded-md"
                          >
                            <div className="text-xs text-[#FFD700] font-bold">
                              {fav.itemType === 'news' ? 'Actualité' : 'Archive'}
                            </div>
                            <div className="text-sm font-bold text-white mt-0.5">
                              {resolveFavoriteTitle(fav.itemType, fav.itemId)}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {memberTab === 'historique' && (
                  <div>
                    {user.history.length === 0 ? (
                      <div className="py-6 text-center text-sm text-neutral-500">
                        <History className="w-6 h-6 mx-auto mb-2 text-neutral-600" />
                        Votre historique de navigation apparaîtra ici.
                      </div>
                    ) : (
                      <ul className="space-y-2.5">
                        {user.history.map((entry) => (
                          <li
                            key={`${entry.itemType}-${entry.itemId}-${entry.viewedAt}`}
                            className="p-3 bg-neutral-950 border border-white/10 rounded-md flex items-center justify-between gap-3"
                          >
                            <div>
                              <div className="text-xs text-neutral-400">
                                {entry.itemType === 'news'
                                  ? 'Actualité'
                                  : entry.itemType === 'archive'
                                    ? 'Archive'
                                    : 'Match'}
                              </div>
                              <div className="text-sm font-bold text-white">{entry.title}</div>
                            </div>
                            <span className="text-xs text-neutral-500 tabular-nums shrink-0">
                              {new Date(entry.viewedAt).toLocaleDateString('fr-FR')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Community Comments Feed */}
          <div className="lg:col-span-7 bg-black border border-white/10 rounded-lg p-6">
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
              <h3 className="font-display text-2xl font-extrabold text-white">
                Fil d&apos;actualité communautaire
              </h3>
              <span className="text-xs text-neutral-400 tabular-nums">
                {feed.length} {feed.length > 1 ? 'réactions' : 'réaction'}
              </span>
            </div>

            {feed.length === 0 ? (
              <div className="py-12 text-center">
                <MessageSquare className="w-8 h-8 text-neutral-600 mx-auto mb-3" />
                <p className="font-display text-xl font-bold text-white mb-1">
                  Aucune discussion pour le moment
                </p>
                <p className="text-sm text-neutral-400">
                  Commentez une actualité ou une archive pour lancer le débat avec les supporters.
                </p>
              </div>
            ) : (
              <ul className="space-y-4">
                {feed.map((item) => (
                  <li
                    key={item.id}
                    className="p-4 bg-neutral-950 border border-white/10 rounded-md"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400 mb-1.5 tabular-nums">
                      <span className="font-bold text-white">{item.userName}</span>
                      {item.userRole === 'ADMIN' && (
                        <span className="font-bold text-[#FFD700]">· Admin</span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="text-[#FFD700] font-medium">
                        {item.targetTitle || 'Publication Taraji'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{new Date(item.createdAt).toLocaleDateString('fr-FR')}</span>
                    </div>
                    <p className="text-sm text-neutral-200 leading-relaxed">{item.content}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
