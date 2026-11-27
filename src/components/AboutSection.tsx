import { Shield, Trophy, Tv, Users } from 'lucide-react';

export function AboutSection() {
  return (
    <section className="py-14 lg:py-20 bg-black">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-12">
          <p className="text-xs font-bold tracking-widest text-[#FFD700] mb-2">
            Institution · Bab Souika · 1919
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight mb-5">
            À propos de TARAJI
          </h2>
          <p className="text-base sm:text-lg text-neutral-300 leading-relaxed">
            Fondée en janvier 1919 à Tunis, l&apos;Espérance Sportive de Tunis incarne plus
            d&apos;un siècle de passion, de conquêtes et de fidélité aux couleurs noir, jaune et
            rouge. Cette plateforme rassemble l&apos;actualité du club, la diffusion des matchs sur
            la Chaîne TARAJI, les archives patrimoniales et la voix de ses supporters.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="p-6 bg-neutral-950 border border-white/10 rounded-lg">
            <Shield className="w-6 h-6 text-[#FFD700] mb-4" aria-hidden="true" />
            <h3 className="font-display text-xl font-extrabold text-white mb-2">
              Identité Sang &amp; Or
            </h3>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Le noir de la détermination, le jaune de la lumière et le rouge de la ferveur
              populaire.
            </p>
          </div>

          <div className="p-6 bg-neutral-950 border border-white/10 rounded-lg">
            <Trophy className="w-6 h-6 text-[#E30613] mb-4" aria-hidden="true" />
            <h3 className="font-display text-xl font-extrabold text-white mb-2">
              Archives Préservées
            </h3>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Un espace dédié à la mémoire du club pour conserver vidéos, récits et photographies
              d&apos;époque.
            </p>
          </div>

          <div className="p-6 bg-neutral-950 border border-white/10 rounded-lg">
            <Tv className="w-6 h-6 text-[#FFD700] mb-4" aria-hidden="true" />
            <h3 className="font-display text-xl font-extrabold text-white mb-2">
              Chaîne TARAJI
            </h3>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Un lecteur centralisé pour suivre les rencontres via les flux tiers Yassin TV et
              Yalla Shoot.
            </p>
          </div>

          <div className="p-6 bg-neutral-950 border border-white/10 rounded-lg">
            <Users className="w-6 h-6 text-[#E30613] mb-4" aria-hidden="true" />
            <h3 className="font-display text-xl font-extrabold text-white mb-2">
              Communauté Active
            </h3>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Un espace sécurisé permettant aux membres de réagir, commenter et sauvegarder leurs
              moments favoris.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
