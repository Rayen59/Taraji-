import { useState, type FormEvent } from 'react';
import {
  Bookmark,
  Heart,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import type { NewsArticle, UserProfile } from '../types.ts';
import { SmartImage } from './SmartImage.tsx';

interface NewsSectionProps {
  articles: NewsArticle[];
  user: UserProfile | null;
  onRefresh: () => Promise<void>;
  onOpenAuth: () => void;
  onFavoriteChanged: (favorites: UserProfile['favorites']) => void;
  onHistoryRecorded: (itemType: 'news' | 'archive' | 'match', itemId: string, title: string) => void;
  compactPreview?: boolean;
  onViewAll?: () => void;
}

const CATEGORIES = ['Toutes', 'Matchs', 'Transferts', 'Résultats', 'Club'];

export function NewsSection({
  articles,
  user,
  onRefresh,
  onOpenAuth,
  onFavoriteChanged,
  onHistoryRecorded,
  compactPreview = false,
  onViewAll,
}: NewsSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState('Toutes');
  const [activeArticleId, setActiveArticleId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  // Admin editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<NewsArticle | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('Matchs');
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [formContent, setFormContent] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formImageFile, setFormImageFile] = useState<File | null>(null);
  const [formError, setFormError] = useState('');
  const [savingArticle, setSavingArticle] = useState(false);

  const isAdmin = user?.role === 'ADMIN';

  const filtered =
    selectedCategory === 'Toutes'
      ? articles
      : articles.filter((a) => a.category.toLowerCase() === selectedCategory.toLowerCase());

  const displayedArticles = compactPreview ? filtered.slice(0, 3) : filtered;
  const activeArticle = articles.find((a) => a.id === activeArticleId) || null;

  const isFavorite = (articleId: string) =>
    Boolean(user?.favorites.some((f) => f.itemType === 'news' && f.itemId === articleId));

  const openArticleReader = (article: NewsArticle) => {
    setActiveArticleId(article.id);
    setCommentError('');
    if (user) {
      onHistoryRecorded('news', article.id, article.title);
    }
  };

  const openCreateModal = () => {
    setEditingArticle(null);
    setFormTitle('');
    setFormCategory('Matchs');
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormContent('');
    setFormImageUrl('');
    setFormImageFile(null);
    setFormError('');
    setEditorOpen(true);
  };

  const openEditModal = (article: NewsArticle) => {
    setEditingArticle(article);
    setFormTitle(article.title);
    setFormCategory(article.category);
    setFormDate(article.date);
    setFormContent(article.content);
    setFormImageUrl(article.imageUrl);
    setFormImageFile(null);
    setFormError('');
    setEditorOpen(true);
  };

  const handleSaveArticle = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSavingArticle(true);
    try {
      if (editingArticle) {
        await api.updateNews(editingArticle.id, {
          title: formTitle,
          category: formCategory,
          date: formDate,
          content: formContent,
          imageUrl: formImageUrl,
        });
      } else {
        const fd = new FormData();
        fd.append('title', formTitle);
        fd.append('category', formCategory);
        fd.append('date', formDate);
        fd.append('content', formContent);
        if (formImageUrl) fd.append('imageUrl', formImageUrl);
        if (formImageFile) fd.append('imageFile', formImageFile);
        await api.createNews(fd);
      }
      setEditorOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erreur lors de la publication.');
    } finally {
      setSavingArticle(false);
    }
  };

  const handleDeleteArticle = async (id: string) => {
    try {
      await api.deleteNews(id);
      if (activeArticleId === id) setActiveArticleId(null);
      await onRefresh();
    } catch {
      // handled silently
    }
  };

  const handleToggleLike = async (id: string) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    try {
      await api.toggleNewsLike(id);
      await onRefresh();
    } catch {
      // ignore
    }
  };

  const handleToggleFav = async (id: string) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    try {
      const res = await api.toggleFavorite('news', id);
      onFavoriteChanged(res.favorites);
    } catch {
      // ignore
    }
  };

  const handleAddComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!activeArticle || !commentText.trim()) return;
    setCommentError('');
    setSubmittingComment(true);
    try {
      await api.commentNews(activeArticle.id, commentText.trim());
      setCommentText('');
      await onRefresh();
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Impossible de publier.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await api.deleteComment(commentId);
      await onRefresh();
    } catch {
      // ignore
    }
  };

  return (
    <section className="py-14 lg:py-20 bg-black border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs font-bold tracking-widest text-[#FFD700] mb-2">
              Actualités Sang &amp; Or
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              À la une de l&apos;Espérance
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-neutral-950 border border-white/10 rounded-md">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-bold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[#FFD700] text-black'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[#E30613] text-white rounded-md hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Publier un article</span>
              </button>
            )}
          </div>
        </div>

        {displayedArticles.length === 0 ? (
          <div className="py-14 px-6 border border-white/10 bg-neutral-950 rounded-lg text-center">
            <p className="font-display text-2xl font-extrabold text-white mb-2">
              Aucune actualité publiée pour le moment
            </p>
            <p className="text-sm font-bold text-neutral-400">
              {isAdmin
                ? 'En tant qu’administrateur, utilisez le bouton « Publier un article » pour partager les actualités officielles de l’Espérance.'
                : 'Seul l’administrateur publie les actualités officielles de l’Espérance Sportive de Tunis.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Lead Story */}
            {displayedArticles[0] && (
              <article className="lg:col-span-7 bg-neutral-950 border border-white/10 rounded-lg overflow-hidden flex flex-col">
                <button
                  type="button"
                  onClick={() => openArticleReader(displayedArticles[0])}
                  className="relative aspect-[16/10] w-full overflow-hidden text-left cursor-pointer group"
                >
                  <SmartImage
                    src={displayedArticles[0].imageUrl}
                    alt={displayedArticles[0].title}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"
                  />
                </button>
                <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-neutral-400 mb-3 tabular-nums">
                      <span className="font-bold text-[#FFD700]">
                        {displayedArticles[0].category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{displayedArticles[0].date}</span>
                      <span aria-hidden="true">·</span>
                      <span>{displayedArticles[0].author}</span>
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white mb-3 leading-tight">
                      <button
                        type="button"
                        onClick={() => openArticleReader(displayedArticles[0])}
                        className="text-left hover:text-[#FFD700] transition-colors cursor-pointer"
                      >
                        {displayedArticles[0].title}
                      </button>
                    </h3>
                    <p className="text-sm sm:text-base text-neutral-300 leading-relaxed line-clamp-3 mb-6">
                      {displayedArticles[0].content}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-white/10">
                    <div className="flex items-center gap-4 text-xs text-neutral-300 tabular-nums">
                      <button
                        type="button"
                        onClick={() => handleToggleLike(displayedArticles[0].id)}
                        className={`inline-flex items-center gap-1.5 font-bold cursor-pointer ${
                          displayedArticles[0].likedByMe
                            ? 'text-[#E30613]'
                            : 'text-neutral-300 hover:text-[#FFD700]'
                        }`}
                      >
                        <Heart
                          className="w-4 h-4"
                          fill={displayedArticles[0].likedByMe ? 'currentColor' : 'none'}
                        />
                        <span>{displayedArticles[0].likeCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openArticleReader(displayedArticles[0])}
                        className="inline-flex items-center gap-1.5 font-bold text-neutral-300 hover:text-[#FFD700] cursor-pointer"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>{displayedArticles[0].comments.length}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleFav(displayedArticles[0].id)}
                        aria-label="Ajouter aux favoris"
                        className={`inline-flex items-center gap-1 font-bold cursor-pointer ${
                          isFavorite(displayedArticles[0].id)
                            ? 'text-[#FFD700]'
                            : 'text-neutral-400 hover:text-[#FFD700]'
                        }`}
                      >
                        <Bookmark
                          className="w-4 h-4"
                          fill={isFavorite(displayedArticles[0].id) ? 'currentColor' : 'none'}
                        />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(displayedArticles[0])}
                            aria-label="Modifier l'article"
                            className="p-2 text-neutral-400 hover:text-[#FFD700] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteArticle(displayedArticles[0].id)}
                            aria-label="Supprimer l'article"
                            className="p-2 text-neutral-400 hover:text-[#E30613] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => openArticleReader(displayedArticles[0])}
                        className="text-xs font-bold text-[#FFD700] hover:underline cursor-pointer"
                      >
                        Lire l&apos;article →
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            )}

            {/* Secondary Articles Column */}
            <div className="lg:col-span-5 flex flex-col gap-6">
              {displayedArticles.slice(1).map((article) => (
                <article
                  key={article.id}
                  className="bg-neutral-950 border border-white/10 rounded-lg overflow-hidden flex flex-col sm:flex-row lg:flex-col xl:flex-row"
                >
                  <button
                    type="button"
                    onClick={() => openArticleReader(article)}
                    className="sm:w-44 lg:w-full xl:w-44 aspect-[4/3] shrink-0 overflow-hidden cursor-pointer group"
                  >
                    <SmartImage
                      src={article.imageUrl}
                      alt={article.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </button>
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-neutral-400 mb-2 tabular-nums">
                        <span className="font-bold text-[#FFD700]">{article.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{article.date}</span>
                      </div>
                      <h3 className="font-display text-xl font-extrabold text-white mb-2 leading-snug">
                        <button
                          type="button"
                          onClick={() => openArticleReader(article)}
                          className="text-left hover:text-[#FFD700] transition-colors cursor-pointer"
                        >
                          {article.title}
                        </button>
                      </h3>
                      <p className="text-xs text-neutral-400 line-clamp-2 mb-3">
                        {article.content}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-white/10 text-xs">
                      <div className="flex items-center gap-3 text-neutral-300 tabular-nums">
                        <button
                          type="button"
                          onClick={() => handleToggleLike(article.id)}
                          className={`inline-flex items-center gap-1 font-bold cursor-pointer ${
                            article.likedByMe
                              ? 'text-[#E30613]'
                              : 'text-neutral-400 hover:text-[#FFD700]'
                          }`}
                        >
                          <Heart
                            className="w-3.5 h-3.5"
                            fill={article.likedByMe ? 'currentColor' : 'none'}
                          />
                          <span>{article.likeCount}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openArticleReader(article)}
                          className="inline-flex items-center gap-1 font-bold text-neutral-400 hover:text-[#FFD700] cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>{article.comments.length}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(article)}
                              aria-label="Modifier"
                              className="p-1.5 text-neutral-400 hover:text-[#FFD700] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteArticle(article.id)}
                              aria-label="Supprimer"
                              className="p-1.5 text-neutral-400 hover:text-[#E30613] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => openArticleReader(article)}
                          className="font-bold text-[#FFD700] hover:underline cursor-pointer"
                        >
                          Lire
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {compactPreview && onViewAll && articles.length > 0 && (
          <div className="mt-8 flex justify-end">
            <button
              type="button"
              onClick={onViewAll}
              className="px-5 py-2.5 text-sm font-bold text-[#FFD700] border border-[#FFD700]/40 rounded-md hover:bg-[#FFD700] hover:text-black transition-colors cursor-pointer"
            >
              Toutes les actualités →
            </button>
          </div>
        )}
      </div>

      {/* Article Reader Modal */}
      {activeArticle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-neutral-950 border border-white/15 rounded-lg">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-neutral-950/95 border-b border-white/10">
              <div className="text-xs font-bold text-[#FFD700] tabular-nums">
                {activeArticle.category} · {activeArticle.date}
              </div>
              <button
                type="button"
                onClick={() => setActiveArticleId(null)}
                aria-label="Fermer l'article"
                className="p-2 text-neutral-400 hover:text-white rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="aspect-[16/9] w-full overflow-hidden bg-black">
              <SmartImage
                src={activeArticle.imageUrl}
                alt={activeArticle.title}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="p-6 sm:p-8">
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white mb-2">
                {activeArticle.title}
              </h2>
              <p className="text-xs text-neutral-400 mb-6">
                Par <span className="font-bold text-neutral-200">{activeArticle.author}</span>
              </p>

              <div className="space-y-4 text-neutral-200 leading-relaxed whitespace-pre-line mb-8">
                {activeArticle.content}
              </div>

              <div className="flex items-center gap-4 py-4 border-y border-white/10 mb-6">
                <button
                  type="button"
                  onClick={() => handleToggleLike(activeArticle.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-md border transition-colors cursor-pointer ${
                    activeArticle.likedByMe
                      ? 'bg-[#E30613] border-[#E30613] text-white'
                      : 'border-white/15 text-neutral-200 hover:border-[#FFD700]'
                  }`}
                >
                  <Heart
                    className="w-4 h-4"
                    fill={activeArticle.likedByMe ? 'currentColor' : 'none'}
                  />
                  <span className="tabular-nums">{activeArticle.likeCount} J&apos;aime</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleFav(activeArticle.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-md border transition-colors cursor-pointer ${
                    isFavorite(activeArticle.id)
                      ? 'bg-[#FFD700] border-[#FFD700] text-black'
                      : 'border-white/15 text-neutral-200 hover:border-[#FFD700]'
                  }`}
                >
                  <Bookmark
                    className="w-4 h-4"
                    fill={isFavorite(activeArticle.id) ? 'currentColor' : 'none'}
                  />
                  <span>{isFavorite(activeArticle.id) ? 'Enregistré' : 'Favori'}</span>
                </button>
              </div>

              {/* Comments */}
              <div>
                <h3 className="font-display text-xl font-bold text-white mb-4">
                  Commentaires ({activeArticle.comments.length})
                </h3>
                <form onSubmit={handleAddComment} className="mb-6 space-y-3">
                  <textarea
                    rows={3}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder={
                      user
                        ? 'Partagez votre réaction Sang et Or...'
                        : 'Connectez-vous pour publier un commentaire...'
                    }
                    className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#FFD700]"
                  />
                  {commentError && <p className="text-xs text-red-400">{commentError}</p>}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submittingComment}
                      className="px-4 py-2 text-sm font-bold bg-[#FFD700] text-black rounded-md hover:bg-yellow-300 disabled:opacity-50 cursor-pointer"
                    >
                      {user ? 'Publier le commentaire' : 'Connexion requise'}
                    </button>
                  </div>
                </form>

                {activeArticle.comments.length === 0 ? (
                  <p className="text-sm text-neutral-500">
                    Aucun commentaire pour le moment. Soyez le premier à réagir.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {activeArticle.comments.map((c) => (
                      <li
                        key={c.id}
                        className="p-4 bg-black border border-white/10 rounded-md flex items-start justify-between gap-4"
                      >
                        <div>
                          <div className="text-xs text-neutral-400 mb-1">
                            <span className="font-bold text-white">{c.userName}</span>
                            {c.userRole === 'ADMIN' && (
                              <span className="text-[#FFD700] font-bold"> · Admin</span>
                            )}
                            <span aria-hidden="true"> · </span>
                            <span className="tabular-nums">
                              {new Date(c.createdAt).toLocaleDateString('fr-FR')}
                            </span>
                          </div>
                          <p className="text-sm text-neutral-200">{c.content}</p>
                        </div>
                        {(user?.id === c.userId || isAdmin) && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(c.id)}
                            aria-label="Supprimer le commentaire"
                            className="p-1.5 text-neutral-500 hover:text-[#E30613] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Article Create/Edit Modal */}
      {editorOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl bg-neutral-950 border border-white/15 rounded-lg p-6 sm:p-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-display text-2xl font-extrabold text-white">
                {editingArticle ? "Modifier l'actualité" : 'Nouvel article Taraji'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-2 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveArticle} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-neutral-200 mb-1">Titre</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Titre de l'actualité"
                  className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-neutral-200 mb-1">Catégorie</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white focus:outline-none focus:border-[#FFD700]"
                  >
                    <option value="Matchs">Matchs</option>
                    <option value="Transferts">Transferts</option>
                    <option value="Résultats">Résultats</option>
                    <option value="Club">Club</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-neutral-200 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
              </div>

              {!editingArticle && (
                <div>
                  <label className="block text-sm font-bold text-neutral-200 mb-1">
                    Importer une image (optionnel)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setFormImageFile(e.target.files?.[0] || null)}
                    className="w-full text-sm text-neutral-300 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-bold file:bg-[#FFD700] file:text-black hover:file:bg-yellow-300"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-neutral-200 mb-1">
                  Ou URL d&apos;image (optionnel)
                </label>
                <input
                  type="text"
                  value={formImageUrl}
                  onChange={(e) => setFormImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-neutral-200 mb-1">Contenu</label>
                <textarea
                  rows={5}
                  required
                  minLength={10}
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  placeholder="Rédigez l'article complet..."
                  className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              {formError && <p className="text-sm text-red-400">{formError}</p>}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 text-sm font-bold text-neutral-300 border border-white/15 rounded-md cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingArticle}
                  className="px-5 py-2 text-sm font-bold bg-[#E30613] text-white rounded-md hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  {savingArticle ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
