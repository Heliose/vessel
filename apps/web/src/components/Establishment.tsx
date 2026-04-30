interface Props {
  companyDisplayName: string;
  roomNumber: number;
  onBegin: () => void;
}

export function Establishment({ companyDisplayName, roomNumber, onBegin }: Props) {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-8 text-center">
      <div className="text-xs uppercase tracking-widest text-[var(--vessel-dim)]">
        Room {roomNumber}
      </div>
      <h1 className="mt-12 text-2xl md:text-4xl leading-relaxed font-serif max-w-2xl">
        An intelligence was built from {companyDisplayName}'s infrastructure.
      </h1>
      <p className="mt-12 max-w-md text-base md:text-lg text-[var(--vessel-fg)]/80 leading-relaxed">
        Proceeding will bring it to life. This will take 40 seconds. It cannot be undone.
      </p>
      <button
        type="button"
        onClick={onBegin}
        className="mt-16 px-12 py-3 text-sm uppercase tracking-widest"
      >
        Begin
      </button>
    </main>
  );
}
