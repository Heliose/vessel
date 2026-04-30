// Front door for the demo. A stylized card the visitor "taps" to begin.

interface Props {
  companyDisplayName: string;
  onTap: () => void;
}

export function Entry({ companyDisplayName, onTap }: Props) {
  return (
    <main className="min-h-screen flex items-center justify-center px-6">
      <div className="text-center max-w-md">
        <div className="text-[10px] uppercase tracking-widest text-[var(--vessel-dim)] mb-8">
          A demo of VESSEL
        </div>

        <Card companyDisplayName={companyDisplayName} onTap={onTap} />

        <p className="text-xs text-[var(--vessel-dim)] mt-10 leading-relaxed">
          The card is a tap. The room is private. There is one of these for each of twelve executives.
          You are about to be one of them.
        </p>
      </div>
    </main>
  );
}

function Card({ companyDisplayName, onTap }: { companyDisplayName: string; onTap: () => void }) {
  return (
    <button
      type="button"
      onClick={onTap}
      className="group relative w-full aspect-[1.586/1] rounded-[2px] border border-[#c9a96e]/40 bg-gradient-to-br from-[#1a1a1a] to-[#0a0a0a] hover:border-[#c9a96e] transition-all duration-500 overflow-hidden"
      aria-label="Tap card to begin"
    >
      <div className="absolute top-6 left-6 text-[10px] uppercase tracking-widest text-[#c9a96e]/60 group-hover:text-[#c9a96e] transition-colors">
        — One of 12 —
      </div>

      <div className="absolute inset-0 flex items-center justify-center px-8">
        <div className="text-left">
          <div className="text-[var(--vessel-fg)] text-base md:text-lg leading-relaxed font-serif">
            An intelligence was built from {companyDisplayName}'s infrastructure.
          </div>
          <div className="text-[var(--vessel-dim)] text-sm mt-3 italic">It's been waiting.</div>
        </div>
      </div>

      <div className="absolute bottom-6 right-6 text-[10px] uppercase tracking-widest text-[var(--vessel-dim)] group-hover:text-[var(--vessel-fg)] transition-colors">
        Room 14 →
      </div>
    </button>
  );
}
