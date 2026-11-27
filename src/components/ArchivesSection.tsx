import { useState, type FormEvent } from 'react';
import {
  Archive,
  Bookmark,
  ExternalLink,
  FileText,
  Film,
  Heart,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import type { ArchiveItem, ArchiveMediaType, UserProfile } from '../types.ts';
import { SmartImage } from './SmartImage.tsx';

interface ArchivesSectionProps {
  archives: ArchiveItem[];
  user: UserProfile | null;
  onRefresh: () => Promise<void>;
  onOpenAuth: () => void;
  onFavoriteChanged: (favorites: UserProfile['favorites']) => void;
  onHistoryRecorded: (itemType: 'news' | 'archive' | 'match', itemId: string, title: string) => void;
}

const ARCHIVE_TABS: { id: 'all' | ArchiveMediaType; label: string }[] = [
  { id: 'all', label: 'Tout' },
  { id: 'video', label: 'Vidéos' },
  { id: 'text', label: 'Récits' },
  { id: 'image', label: 'Photos' },
  { id: 'other', label: 'Documents & Liens' },
];

export function ArchivesSection({
  archives,
  user,
  onRefresh,
  onOpenAuth,
  onFavoriteChanged,
  onHistoryRecorded,
}: ArchivesSectionProps) {
  const [filter, setFilter] = useState<'all' | ArchiveMediaType>('all');
  const [activeArchiveId, setActiveArchiveId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  // Admin upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [mediaType, setMediaType] = useState<ArchiveMediaType>('image');
  const [year, setYear] = useState('2026');
  const [description, setDescription] = useState('');
  const [textContent, setTextContent] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);

  const isAdmin = user?.role === 'ADMIN';

  const filtered = filter === 'all' ? archives : archives.filter((a) => a.mediaType === filter);
  const activeArchive = archives.find((a) => a.id === activeArchiveId) || null;

  const isFavorite = (archiveId: string) =>
    Boolean(user?.favorites.some((f) => f.itemType === 'archive' && f.itemId === archiveId));

  const openArchiveDetail = (item: ArchiveItem) => {
    setActiveArchiveId(item.id);
    setCommentError('');
    if (user) {
      onHistoryRecorded('archive', item.id, item.title);
    }
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setUploadError('');
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('mediaType', mediaType);
      fd.append('year', year);
      fd.append('description', description);
      fd.append('textContent', textContent);
      fd.append('externalUrl', externalUrl);
      if (file) fd.append('file', file);
      await api.createArchive(fd);
      setUploadOpen(false);
      setTitle('');
      setDescription('');
      setTextContent('');
      setExternalUrl('');
      setFile(null);
      await onRefresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Erreur lors de l'envoi.");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteArchive = async (id: string) => {
    try {
      await api.deleteArchive(id);
      if (activeArchiveId === id) setActiveArchiveId(null);
      await onRefresh();
    } catch {
      // ignore
    }
  };

  const handleLike = async (id: string) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    try {
      await api.toggleArchiveLike(id);
      await onRefresh();
    } catch {
      // ignore
    }
  };

  const handleFav = async (id: string) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    try {
      const res = await api.toggleFavorite('archive', id);
      onFavoriteChanged(res.favorites);
    } catch {
      // ignore
    }
  };

  const handleComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!activeArchive || !commentText.trim()) return;
    setCommentError('');
    setSubmittingComment(true);
    try {
      await api.commentArchive(activeArchive.id, commentText.trim());
      setCommentText('');
      await onRefresh();
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Erreur de publication.');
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

  const renderTypeIcon = (type: ArchiveMediaType) => {
    switch (type) {
      case 'video':
        return <Film className="w-4 h-4 text-[#E30613]" aria-hidden="true" />;
      case 'image':
        return <ImageIcon className="w-4 h-4 text-[#FFD700]" aria-hidden="true" />;
      case 'text':
        return <FileText className="w-4 h-4 text-[#FFD700]" aria-hidden="true" />;
      default:
        return <Archive className="w-4 h-4 text-neutral-300" aria-hidden="true" />;
    }
  };

  const typeLabel = (type: ArchiveMediaType) => {
    switch (type) {
      case 'video':
        return 'Vidéo';
      case 'image':
        return 'Image';
      case 'text':
        return 'Récit';
      default:
        return 'Document / Lien';
    }
  };

  return (
    <section className="py-14 lg:py-20 bg-black border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs font-bold tracking-widest text-[#FFD700] mb-2">
              Mémoire du Club · Trophées &amp; Légendes
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              Taraji Archives
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-neutral-950 border border-white/10 rounded-md">
              {ARCHIVE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-bold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#FFD700] text-black'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setUploadError('');
                  setUploadOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[#E30613] text-white rounded-md hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Ajouter aux archives</span>
              </button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 bg-neutral-950 border border-white/10 rounded-lg text-center">
            <Archive className="w-9 h-9 text-[#FFD700] mx-auto mb-3" aria-hidden="true" />
            <h3 className="font-display text-2xl font-bold text-white mb-2">
              Aucune archive publiée pour le moment
            </h3>
            <p className="text-sm text-neutral-400 max-w-lg mx-auto">
              {isAdmin
                ? 'En tant qu’administrateur, vous pouvez importer des vidéos depuis votre galerie, publier des récits, ajouter des photos d’époque ou partager des documents.'
                : 'Les moments historiques, trophées et vidéos d’époque de l’Espérance seront bientôt disponibles ici. Les membres peuvent liker et commenter chaque pièce d’archive.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((item) => (
              <article
                key={item.id}
                className="bg-neutral-950 border border-white/10 rounded-lg overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {item.mediaType === 'image' && (item.fileUrl || item.externalUrl) && (
                    <button
                      type="button"
                      onClick={() => openArchiveDetail(item)}
                      className="aspect-[4/3] w-full overflow-hidden block cursor-pointer"
                    >
                      <SmartImage
                        src={item.fileUrl || item.externalUrl}
                        alt={item.title}
                        className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                      />
                    </button>
                  )}

                  {item.mediaType === 'video' && item.fileUrl && (
                    <div className="aspect-[4/3] w-full bg-black">
                      <video
                        src={item.fileUrl}
                        controls
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="p-5">
                    <div className="flex items-center gap-2 text-xs text-neutral-400 mb-2 tabular-nums">
                      {renderTypeIcon(item.mediaType)}
                      <span className="font-bold text-[#FFD700]">{typeLabel(item.mediaType)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.year}</span>
                    </div>
                    <h3 className="font-display text-xl font-extrabold text-white mb-2">
                      <button
                        type="button"
                        onClick={() => openArchiveDetail(item)}
                        className="text-left hover:text-[#FFD700] transition-colors cursor-pointer"
                      >
                        {item.title}
                      </button>
                    </h3>
                    <p className="text-sm text-neutral-300 line-clamp-3">
                      {item.description || item.textContent}
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-white/10 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3 text-neutral-300 tabular-nums">
                    <button
                      type="button"
                      onClick={() => handleLike(item.id)}
                      className={`inline-flex items-center gap-1 font-bold cursor-pointer ${
                        item.likedByMe
                          ? 'text-[#E30613]'
                          : 'text-neutral-400 hover:text-[#FFD700]'
                      }`}
                    >
                      <Heart
                        className="w-3.5 h-3.5"
                        fill={item.likedByMe ? 'currentColor' : 'none'}
                      />
                      <span>{item.likeCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openArchiveDetail(item)}
                      className="inline-flex items-center gap-1 font-bold text-neutral-400 hover:text-[#FFD700] cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{item.comments.length}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFav(item.id)}
                      aria-label="Favori"
                      className={`cursor-pointer ${
                        isFavorite(item.id)
                          ? 'text-[#FFD700]'
                          : 'text-neutral-400 hover:text-[#FFD700]'
                      }`}
                    >
                      <Bookmark
                        className="w-3.5 h-3.5"
                        fill={isFavorite(item.id) ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteArchive(item.id)}
                        aria-label="Supprimer l'archive"
                        className="p-1.5 text-neutral-400 hover:text-[#E30613] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openArchiveDetail(item)}
                      className="font-bold text-[#FFD700] hover:underline cursor-pointer"
                    >
                      Consulter →
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Archive Detail Modal */}
      {activeArchive && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-neutral-950 border border-white/15 rounded-lg">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-neutral-950/95 border-b border-white/10">
              <div className="text-xs font-bold text-[#FFD700]">
                {typeLabel(activeArchive.mediaType)} · {activeArchive.year}
              </div>
              <button
                type="button"
                onClick={() => setActiveArchiveId(null)}
                className="p-2 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 sm:p-8">
              <h2 className="font-display text-3xl font-extrabold text-white mb-4">
                {activeArchive.title}
              </h2>

              {activeArchive.mediaType === 'image' &&
                (activeArchive.fileUrl || activeArchive.externalUrl) && (
                  <div className="mb-6 rounded-md overflow-hidden bg-black">
                    <SmartImage
                      src={activeArchive.fileUrl || activeArchive.externalUrl}
                      alt={activeArchive.title}
                      className="w-full max-h-[460px] object-contain mx-auto"
                    />
                  </div>
                )}

              {activeArchive.mediaType === 'video' && activeArchive.fileUrl && (
                <div className="mb-6 rounded-md overflow-hidden bg-black">
                  <video src={activeArchive.fileUrl} controls className="w-full max-h-[460px]" />
                </div>
              )}

              {activeArchive.description && (
                <p className="text-neutral-300 mb-4 leading-relaxed">{activeArchive.description}</p>
              )}

              {activeArchive.textContent && (
                <div className="p-5 bg-black border border-white/10 rounded-md text-neutral-200 leading-relaxed whitespace-pre-line mb-6">
                  {activeArchive.textContent}
                </div>
              )}

              {(activeArchive.externalUrl ||
                (activeArchive.fileUrl && activeArchive.mediaType === 'other')) && (
                <div className="mb-6">
                  <a
                    href={activeArchive.fileUrl || activeArchive.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold bg-[#FFD700] text-black rounded-md hover:bg-yellow-300"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Ouvrir la ressource d&apos;archive</span>
                  </a>
                </div>
              )}

              <div className="flex items-center gap-4 py-4 border-y border-white/10 mb-6">
                <button
                  type="button"
                  onClick={() => handleLike(activeArchive.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-md border cursor-pointer ${
                    activeArchive.likedByMe
                      ? 'bg-[#E30613] border-[#E30613] text-white'
                      : 'border-white/15 text-neutral-200 hover:border-[#FFD700]'
                  }`}
                >
                  <Heart
                    className="w-4 h-4"
                    fill={activeArchive.likedByMe ? 'currentColor' : 'none'}
                  />
                  <span className="tabular-nums">{activeArchive.likeCount} J&apos;aime</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleFav(activeArchive.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-md border cursor-pointer ${
                    isFavorite(activeArchive.id)
                      ? 'bg-[#FFD700] border-[#FFD700] text-black'
                      : 'border-white/15 text-neutral-200 hover:border-[#FFD700]'
                  }`}
                >
                  <Bookmark
                    className="w-4 h-4"
                    fill={isFavorite(activeArchive.id) ? 'currentColor' : 'none'}
                  />
                  <span>{isFavorite(activeArchive.id) ? 'Enregistré' : 'Favori'}</span>
                </button>
              </div>

              <div>
                <h3 className="font-display text-xl font-bold text-white mb-4">
                  Commentaires ({activeArchive.comments.length})
                </h3>
                <form onSubmit={handleComment} className="mb-6 space-y-3">
                  <textarea
                    rows={3}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder={
                      user
                        ? 'Votre témoignage ou commentaire...'
                        : 'Connectez-vous pour commenter cette archive...'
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
                      {user ? 'Publier' : 'Connexion requise'}
                    </button>
                  </div>
                </form>

                {activeArchive.comments.length === 0 ? (
                  <p className="text-sm text-neutral-500">Aucun commentaire pour cette archive.</p>
                ) : (
                  <ul className="space-y-3">
                    {activeArchive.comments.map((c) => (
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

      {/* Admin Upload Modal */}
      {uploadOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl bg-neutral-950 border border-white/15 rounded-lg p-6 sm:p-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="font-display text-2xl font-extrabold text-white">
                Publier dans Taraji Archives
              </h3>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="p-2 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-neutral-200 mb-1">
                  Type de contenu
                </label>
                <select
                  value={mediaType}
                  onChange={(e) => setMediaType(e.target.value as ArchiveMediaType)}
                  className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white focus:outline-none focus:border-[#FFD700]"
                >
                  <option value="video">Vidéo (depuis la galerie)</option>
                  <option value="image">Image / Photo d&apos;époque</option>
                  <option value="text">Texte / Récit historique</option>
                  <option value="other">Autre contenu (Document PDF, Lien...)</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-bold text-neutral-200 mb-1">Titre</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex. Finale Ligue des Champions 2018"
                    className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-neutral-200 mb-1">Année</label>
                  <input
                    type="text"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    placeholder="2018"
                    className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-neutral-200 mb-1">
                  Importer un fichier (vidéo, photo, PDF, texte)
                </label>
                <input
                  type="file"
                  accept="image/*,video/*,.pdf,.txt"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="w-full text-sm text-neutral-300 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-bold file:bg-[#FFD700] file:text-black hover:file:bg-yellow-300"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-neutral-200 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contexte historique..."
                  className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              {mediaType === 'text' && (
                <div>
                  <label className="block text-sm font-bold text-neutral-200 mb-1">
                    Texte complet
                  </label>
                  <textarea
                    rows={5}
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    placeholder="Récit historique complet..."
                    className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-neutral-200 mb-1">
                  Lien externe (optionnel)
                </label>
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              {uploadError && <p className="text-sm text-red-400">{uploadError}</p>}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="px-4 py-2 text-sm font-bold text-neutral-300 border border-white/15 rounded-md cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-5 py-2 text-sm font-bold bg-[#E30613] text-white rounded-md hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  {uploading ? 'Publication...' : 'Publier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
