import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { UserProfile } from '../types.ts';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (user: UserProfile, memberCount: number) => void;
}

export function AuthModal({ isOpen, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register(name, email, password);
      onAuthenticated(res.user, res.memberCount);
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de la connexion.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md bg-neutral-950 border border-white/15 rounded-lg p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <h2 id="auth-modal-title" className="font-display text-2xl font-extrabold text-white">
            {mode === 'login' ? 'Connexion Taraji' : 'Rejoindre la famille Taraji'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-2 text-neutral-400 hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-1 p-1 bg-neutral-900 rounded-md mb-6 border border-white/10">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`flex-1 py-2 text-sm font-bold rounded transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-[#FFD700] text-black' : 'text-neutral-300 hover:text-white'
            }`}
          >
            Connexion
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`flex-1 py-2 text-sm font-bold rounded transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-[#FFD700] text-black'
                : 'text-neutral-300 hover:text-white'
            }`}
          >
            Inscription
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-sm font-bold text-neutral-200 mb-1.5">
                Nom complet
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex. Youssef Ben Ali"
                className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white placeholder-neutral-500 focus:outline-none focus:border-[#FFD700]"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-sm font-bold text-neutral-200 mb-1.5">
              Adresse email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="supporter@exemple.com"
              className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white placeholder-neutral-500 focus:outline-none focus:border-[#FFD700]"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-sm font-bold text-neutral-200 mb-1.5"
            >
              Mot de passe
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 bg-black border border-white/15 rounded-md text-white placeholder-neutral-500 focus:outline-none focus:border-[#FFD700]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 bg-[#E30613]/15 border border-[#E30613]/50 rounded-md text-sm text-red-200 font-medium"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-[#E30613] hover:bg-red-700 disabled:opacity-50 text-white font-bold rounded-md transition-colors cursor-pointer"
          >
            {loading
              ? 'Traitement en cours...'
              : mode === 'login'
                ? 'Se connecter'
                : 'Créer mon compte'}
          </button>
        </form>
      </div>
    </div>
  );
}
