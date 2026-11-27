import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Hand,
  Mic,
  MicOff,
  Plus,
  Radio,
  Send,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { realtime } from '../lib/realtime.ts';
import type { LiveMessage, LiveRoom, UserProfile } from '../types.ts';

interface LiveRoomPanelProps {
  lives: LiveRoom[];
  user: UserProfile | null;
  onRefresh: () => Promise<void>;
  onOpenAuth: () => void;
}

export function LiveRoomPanel({ lives, user, onRefresh, onOpenAuth }: LiveRoomPanelProps) {
  const [joinedLiveId, setJoinedLiveId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newAmbiance, setNewAmbiance] = useState(true);
  const [creating, setCreating] = useState(false);

  // Real microphone streaming & Stadium ambiance Web Audio engine
  const [micStreamActive, setMicStreamActive] = useState(false);
  const [micPermissionError, setMicPermissionError] = useState('');
  const [ambiancePlaying, setAmbiancePlaying] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ambianceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const myClientId = realtime.getClientId();

  const isAdmin = user?.role === 'ADMIN';
  const activeLives = lives.filter((l) => l.isActive);
  const currentLive = lives.find((l) => l.id === joinedLiveId) || null;
  const myParticipant = currentLive?.participants.find(
    (p) => (myClientId && p.clientId === myClientId) || (user && p.userId === user.id)
  );
  const myMicAllowed = Boolean(myParticipant?.micEnabled);
  const myHandRaised = Boolean(myParticipant?.handRaised);
  const raisedHands = currentLive?.participants.filter((p) => p.handRaised) || [];

  // Join/Leave room lifecycle
  const joinLive = (liveId: string) => {
    setJoinedLiveId(liveId);
    setMicPermissionError('');
    realtime.send('live:join', { liveId });
  };

  const leaveLive = () => {
    stopMicrophone();
    stopAmbianceAudio();
    if (joinedLiveId) {
      realtime.send('live:leave', { liveId: joinedLiveId });
    }
    setJoinedLiveId(null);
  };

  // Stop local microphone cleanly
  const stopMicrophone = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    mediaRecorderRef.current = null;
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        track.stop();
      }
      micStreamRef.current = null;
    }
    setMicStreamActive(false);
  };

  // Start/Stop real microphone streaming automatically when server grants/revokes micEnabled
  useEffect(() => {
    if (!joinedLiveId || !user || !myMicAllowed) {
      stopMicrophone();
      return;
    }

    let cancelled = false;
    const startMic = async () => {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        micStreamRef.current = stream;
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (evt) => {
          if (evt.data.size > 0 && joinedLiveId) {
            const reader = new FileReader();
            reader.onloadend = () => {
              if (typeof reader.result === 'string') {
                realtime.send('live:audio_chunk', {
                  liveId: joinedLiveId,
                  data: reader.result,
                });
              }
            };
            reader.readAsDataURL(evt.data);
          }
        };
        recorder.start(700);
        setMicStreamActive(true);
        setMicPermissionError('');
      } catch {
        setMicPermissionError('Micro autorisé par l’admin (activez le micro dans votre navigateur pour parler).');
      }
    };

    startMic();
    return () => {
      cancelled = true;
      stopMicrophone();
    };
  }, [joinedLiveId, myMicAllowed, user]);

  // Listen for incoming audio chunks from unmuted speakers
  useEffect(() => {
    const off = realtime.on('live:audio_chunk', (payload) => {
      const data = payload as { liveId?: string; data?: string };
      if (!data.data || data.liveId !== joinedLiveId) return;
      try {
        const audio = new Audio(data.data);
        audio.volume = 0.85;
        audio.play().catch(() => {});
      } catch {
        // ignore browser autoplay restriction
      }
    });
    return off;
  }, [joinedLiveId]);

  // Synthesized Web Audio "Ambiance Stade TARAJI" (deep stadium drum rhythm & warm crowd noise)
  const stopAmbianceAudio = () => {
    if (ambianceTimerRef.current) {
      clearInterval(ambianceTimerRef.current);
      ambianceTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAmbiancePlaying(false);
  };

  const toggleAmbianceAudio = () => {
    if (ambiancePlaying) {
      stopAmbianceAudio();
      return;
    }
    try {
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioContextCtor();
      audioCtxRef.current = ctx;

      // Soft warm stadium crowd bed
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i];
        output[i] *= 0.25;
      }
      const crowdSource = ctx.createBufferSource();
      crowdSource.buffer = noiseBuffer;
      crowdSource.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      const crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.08;
      crowdSource.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(ctx.destination);
      crowdSource.start();

      // Stadium Darbouka / Drum beat pulse ("Taraji" cadence)
      const playBeat = (accent: boolean) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(accent ? 115 : 85, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + 0.14);
        gain.gain.setValueAtTime(accent ? 0.14 : 0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.17);
      };

      let step = 0;
      ambianceTimerRef.current = setInterval(() => {
        playBeat(step % 4 === 0);
        step += 1;
      }, 420);

      setAmbiancePlaying(true);
    } catch {
      setAmbiancePlaying(false);
    }
  };

  useEffect(() => {
    return () => {
      stopMicrophone();
      stopAmbianceAudio();
    };
  }, []);

  const handleCreateLive = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await api.createLive({
        title: newTitle,
        description: newDesc,
        ambianceEnabled: newAmbiance,
      });
      setCreateOpen(false);
      setNewTitle('');
      setNewDesc('');
      await onRefresh();
      joinLive(res.live.id);
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteLive = async (id: string) => {
    if (joinedLiveId === id) leaveLive();
    await api.deleteLive(id);
    await onRefresh();
  };

  const handleToggleRaiseHand = () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!joinedLiveId) return;
    realtime.send('live:raise_hand', { liveId: joinedLiveId, raised: !myHandRaised });
  };

  const handleSendChat = (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!joinedLiveId || !chatInput.trim()) return;
    realtime.send('live:chat', { liveId: joinedLiveId, text: chatInput.trim() });
    setChatInput('');
  };

  return (
    <div className="mt-12 pt-10 border-t border-white/15">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-extrabold tracking-widest text-[#FFD700] mb-1.5">
            Ambiance Taraji · Micros modérés en temps réel
          </p>
          <h3 className="font-display text-2xl sm:text-3xl font-black text-white">
            Salons Live Sang &amp; Or
          </h3>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold bg-[#FFD700] text-black rounded-md hover:bg-yellow-300 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Créer un Live TARAJI</span>
          </button>
        )}
      </div>

      {/* Live Room Cards when not inside a specific room, or switcher */}
      {activeLives.length === 0 ? (
        <div className="p-8 bg-black border border-white/10 rounded-lg text-center">
          <Radio className="w-8 h-8 text-[#FFD700] mx-auto mb-2.5" aria-hidden="true" />
          <p className="font-display text-xl font-extrabold text-white mb-1">
            Aucun salon Live actif pour le moment
          </p>
          <p className="text-sm text-neutral-400">
            {isAdmin
              ? 'Lancez un Live TARAJI pour réunir les supporters avec ambiance stade, micros coupés par défaut et prise de parole sur main levée.'
              : "L'administrateur ouvrira bientôt un salon Live Sang et Or."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          {activeLives.map((live) => {
            const isJoined = joinedLiveId === live.id;
            return (
              <div
                key={live.id}
                className={`p-5 rounded-lg border transition-colors ${
                  isJoined
                    ? 'bg-gradient-to-br from-neutral-950 via-black to-[#1a0507] border-[#FFD700]'
                    : 'bg-black border-white/15 hover:border-[#FFD700]/60'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-extrabold text-[#E30613] mb-1">
                      EN DIRECT · {live.participants.length} connecté
                      {live.participants.length > 1 ? 's' : ''}
                    </div>
                    <h4 className="font-display text-2xl font-black text-white mb-1">
                      {live.title}
                    </h4>
                    <p className="text-xs text-neutral-300">{live.description}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteLive(live.id)}
                        aria-label="Fermer le live"
                        className="p-2 text-neutral-400 hover:text-[#E30613] border border-white/10 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    {isJoined ? (
                      <button
                        type="button"
                        onClick={leaveLive}
                        className="px-4 py-2 text-xs font-extrabold bg-neutral-800 text-white rounded-md hover:bg-neutral-700 cursor-pointer"
                      >
                        Quitter
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => joinLive(live.id)}
                        className="px-4 py-2 text-xs font-extrabold bg-[#E30613] text-white rounded-md hover:bg-red-700 cursor-pointer"
                      >
                        Rejoindre le Live
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Joined Live Room Workspace */}
      {currentLive && (
        <div className="bg-black border-2 border-[#FFD700]/70 rounded-xl overflow-hidden shadow-[0_0_40px_rgba(227,6,19,0.18)]">
          {/* Taraji Stadium Ambiance Header */}
          <div className="p-5 sm:p-6 bg-gradient-to-r from-[#E30613]/25 via-black to-[#FFD700]/20 border-b border-white/15 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex items-end gap-1 h-8 px-2.5 py-1.5 bg-black/80 border border-[#FFD700]/40 rounded-md">
                <span className="w-1.5 h-full bg-[#FFD700] rounded-xs eq-bar" />
                <span
                  className="w-1.5 h-full bg-[#E30613] rounded-xs eq-bar"
                  style={{ animationDelay: '0.15s' }}
                />
                <span
                  className="w-1.5 h-full bg-[#FFD700] rounded-xs eq-bar"
                  style={{ animationDelay: '0.3s' }}
                />
                <span
                  className="w-1.5 h-full bg-[#E30613] rounded-xs eq-bar"
                  style={{ animationDelay: '0.45s' }}
                />
              </div>
              <div>
                <div className="text-xs font-extrabold text-[#FFD700]">
                  AMBIANCE TARAJI EN DIRECT
                </div>
                <h4 className="font-display text-2xl sm:text-3xl font-black text-white">
                  {currentLive.title}
                </h4>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Stadium Ambiance Audio Toggle */}
              {currentLive.ambianceEnabled && (
                <button
                  type="button"
                  onClick={toggleAmbianceAudio}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-extrabold rounded-md border transition-colors cursor-pointer ${
                    ambiancePlaying
                      ? 'bg-[#FFD700] text-black border-[#FFD700]'
                      : 'bg-black text-white border-white/20 hover:border-[#FFD700]'
                  }`}
                >
                  {ambiancePlaying ? (
                    <>
                      <Volume2 className="w-4 h-4" />
                      <span>Ambiance stade active</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-4 h-4" />
                      <span>Activer ambiance stade</span>
                    </>
                  )}
                </button>
              )}

              {/* User Microphone Status & Raise Hand Control */}
              {!user ? (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-extrabold bg-[#E30613] text-white rounded-md cursor-pointer"
                >
                  <Hand className="w-4 h-4" />
                  <span>Connexion pour lever la main</span>
                </button>
              ) : (
                <>
                  <div
                    className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-extrabold rounded-md border ${
                      myMicAllowed
                        ? 'bg-[#FFD700] text-black border-[#FFD700]'
                        : 'bg-neutral-950 text-neutral-300 border-white/15'
                    }`}
                  >
                    {myMicAllowed ? (
                      <>
                        <Mic className="w-4 h-4" />
                        <span>
                          {micStreamActive ? 'Micro ouvert · À l’antenne' : 'Micro autorisé'}
                        </span>
                      </>
                    ) : (
                      <>
                        <MicOff className="w-4 h-4 text-[#E30613]" />
                        <span>Micro fermé par défaut</span>
                      </>
                    )}
                  </div>

                  {!isAdmin && !myMicAllowed && (
                    <button
                      type="button"
                      onClick={handleToggleRaiseHand}
                      className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-extrabold rounded-md transition-colors cursor-pointer ${
                        myHandRaised
                          ? 'bg-[#FFD700] text-black'
                          : 'bg-[#E30613] text-white hover:bg-red-700'
                      }`}
                    >
                      <Hand className="w-4 h-4" />
                      <span>{myHandRaised ? 'Main levée (Annuler)' : 'Lever la main'}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {micPermissionError && (
            <div className="px-6 py-2 bg-[#FFD700]/15 border-b border-[#FFD700]/30 text-xs font-bold text-[#FFD700]">
              {micPermissionError}
            </div>
          )}

          {/* Admin Mass Moderation Bar */}
          {isAdmin && (
            <div className="px-6 py-4 bg-neutral-950 border-b border-white/15 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs font-extrabold text-[#FFD700]">
                Contrôle Administrateur des Micros ({currentLive.participants.length} participants)
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => realtime.send('admin:mute_all', { liveId: currentLive.id })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[#E30613] text-white rounded-md hover:bg-red-700 cursor-pointer"
                >
                  <MicOff className="w-3.5 h-3.5" />
                  <span>Fermer tous les micros</span>
                </button>
                <button
                  type="button"
                  onClick={() => realtime.send('admin:unmute_all', { liveId: currentLive.id })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[#FFD700] text-black rounded-md hover:bg-yellow-300 cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Ouvrir tous les micros</span>
                </button>
              </div>
            </div>
          )}

          {/* Body Grid: Participants + Hand Raises + Live Chat */}
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
            {/* Left: Participants & Hand Raises */}
            <div className="lg:col-span-5 p-5 space-y-5">
              {isAdmin && raisedHands.length > 0 && (
                <div className="p-4 bg-[#FFD700]/10 border border-[#FFD700]/50 rounded-lg">
                  <div className="text-xs font-extrabold text-[#FFD700] mb-3 flex items-center gap-1.5">
                    <Hand className="w-4 h-4" />
                    <span>Demandes de parole ({raisedHands.length})</span>
                  </div>
                  <ul className="space-y-2">
                    {raisedHands.map((p) => (
                      <li
                        key={p.clientId}
                        className="flex items-center justify-between gap-2 p-2.5 bg-black border border-white/10 rounded-md"
                      >
                        <span className="text-sm font-bold text-white truncate">{p.name}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              realtime.send('admin:accept_hand', {
                                liveId: currentLive.id,
                                targetClientId: p.clientId,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-extrabold bg-[#FFD700] text-black rounded cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Accepter</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              realtime.send('admin:reject_hand', {
                                liveId: currentLive.id,
                                targetClientId: p.clientId,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-extrabold bg-neutral-800 text-neutral-200 rounded hover:bg-[#E30613] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <h5 className="text-xs font-extrabold text-neutral-400 mb-3 flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#FFD700]" />
                  <span>Participants en direct ({currentLive.participants.length})</span>
                </h5>
                <ul className="space-y-2 max-h-72 overflow-y-auto">
                  {currentLive.participants.map((p) => (
                    <li
                      key={p.clientId}
                      className="p-3 bg-neutral-950 border border-white/10 rounded-md flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-white truncate">
                          {p.name}{' '}
                          {p.role === 'ADMIN' && (
                            <span className="text-xs text-[#FFD700]">· Admin</span>
                          )}
                        </div>
                        <div className="text-[11px] font-bold text-neutral-400">
                          {p.micEnabled
                            ? 'Micro ouvert'
                            : p.handRaised
                              ? 'Main levée'
                              : 'Micro fermé'}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {p.handRaised && (
                          <Hand className="w-4 h-4 text-[#FFD700]" aria-label="Main levée" />
                        )}
                        {isAdmin && !p.isGuest && p.role !== 'ADMIN' ? (
                          <button
                            type="button"
                            onClick={() =>
                              realtime.send('admin:set_user_mic', {
                                liveId: currentLive.id,
                                targetClientId: p.clientId,
                                micEnabled: !p.micEnabled,
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-extrabold rounded cursor-pointer ${
                              p.micEnabled
                                ? 'bg-[#E30613] text-white'
                                : 'bg-[#FFD700] text-black'
                            }`}
                          >
                            {p.micEnabled ? (
                              <>
                                <MicOff className="w-3.5 h-3.5" />
                                <span>Couper</span>
                              </>
                            ) : (
                              <>
                                <Mic className="w-3.5 h-3.5" />
                                <span>Ouvrir</span>
                              </>
                            )}
                          </button>
                        ) : p.micEnabled ? (
                          <Mic className="w-4 h-4 text-[#FFD700]" />
                        ) : (
                          <MicOff className="w-4 h-4 text-neutral-500" />
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Right: Instant Live Chat */}
            <div className="lg:col-span-7 p-5 flex flex-col justify-between min-h-[320px]">
              <div>
                <h5 className="text-xs font-extrabold text-neutral-400 mb-3">
                  Discussion instantanée du Live
                </h5>
                <div className="space-y-2.5 max-h-64 overflow-y-auto mb-4 pr-1">
                  {currentLive.messages.length === 0 ? (
                    <p className="text-xs text-neutral-500 py-8 text-center">
                      Aucun message dans ce Live pour le moment.
                    </p>
                  ) : (
                    currentLive.messages.map((m: LiveMessage) => (
                      <div key={m.id} className="p-2.5 bg-neutral-950 border border-white/10 rounded-md">
                        <div className="text-xs text-neutral-400 mb-0.5">
                          <span className="font-extrabold text-white">{m.userName}</span>
                          {m.userRole === 'ADMIN' && (
                            <span className="font-extrabold text-[#FFD700]"> · Admin</span>
                          )}
                        </div>
                        <p className="text-sm font-medium text-neutral-100">{m.text}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form onSubmit={handleSendChat} className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={
                    user
                      ? 'Écrire en direct aux supporters...'
                      : 'Connectez-vous pour écrire dans le Live...'
                  }
                  className="flex-1 px-3.5 py-2.5 bg-neutral-950 border border-white/15 rounded-md text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#FFD700]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-extrabold bg-[#FFD700] text-black rounded-md hover:bg-yellow-300 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Envoyer</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Admin Create Live Modal */}
      {createOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-neutral-950 border border-[#FFD700]/40 rounded-lg p-6">
            <div className="flex items-center justify-between mb-5">
              <h4 className="font-display text-2xl font-black text-white">
                Créer un Live TARAJI
              </h4>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateLive} className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-neutral-200 mb-1">
                  Titre du Live
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex. Débrief Derby Sang & Or"
                  className="w-full px-3.5 py-2.5 bg-black border border-white/20 rounded-md text-sm font-bold text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-neutral-200 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Ambiance et réactions en direct..."
                  className="w-full px-3.5 py-2.5 bg-black border border-white/20 rounded-md text-sm text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-extrabold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAmbiance}
                  onChange={(e) => setNewAmbiance(e.target.checked)}
                  className="w-4 h-4 accent-[#FFD700]"
                />
                <span>Activer l&apos;ambiance stade TARAJI (micros fermés par défaut)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-neutral-300 border border-white/15 rounded-md cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 text-xs font-extrabold bg-[#E30613] text-white rounded-md hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  {creating ? 'Lancement...' : 'Lancer le Live'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
