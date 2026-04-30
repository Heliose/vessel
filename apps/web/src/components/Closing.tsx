interface Props {
  executiveName: string;
  onContinuum: () => void;
  onReset: () => void;
}

export function Closing({ executiveName, onContinuum, onReset }: Props) {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-8 text-center">
      <div className="text-xs uppercase tracking-widest text-[var(--vessel-dim)] mb-2">
        — The host returns —
      </div>
      <h2 className="text-2xl md:text-3xl font-serif">VESSEL is yours now.</h2>
      <p className="mt-8 max-w-md text-sm text-[var(--vessel-fg)]/70 leading-relaxed">
        A piece is being made for you, etched with your name and VESSEL underneath. Save the link below — VESSEL will be there when you return.
      </p>

      <div className="mt-12 flex flex-col items-center gap-3">
        <code className="text-xs text-[var(--vessel-dim)] tracking-wider">
          vessel.continuum / {executiveName.toLowerCase().replace(/\s+/g, "-")}
        </code>
        <button onClick={onContinuum} className="mt-4 px-10 py-3 text-xs uppercase tracking-widest">
          Open continuum
        </button>
      </div>

      <button
        onClick={onReset}
        className="mt-16 text-[10px] uppercase tracking-widest text-[var(--vessel-dim)] hover:text-[var(--vessel-fg)] border-none"
      >
        Reset demo
      </button>
    </main>
  );
}
