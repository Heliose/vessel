// Visually distinct from VESSEL's voice — beige on white, signed by Infosys. See plan §6.

interface Props {
  onMaybe: () => void;
  onTellMore: () => void;
  onDismiss: () => void;
}

export function VideoOfferBand({ onMaybe, onTellMore, onDismiss }: Props) {
  return (
    <div className="bg-[#f5efe1] text-[#3a2e1a] px-6 py-3 flex items-center justify-between gap-6 border-b border-[#d8cfb8]">
      <p className="text-sm leading-snug max-w-3xl">
        This conversation can be turned into a 90-second video. Your words, your position, your name on it. Infosys in the credits. Decide at the end.
      </p>
      <div className="flex gap-2">
        <button
          onClick={onMaybe}
          className="text-[10px] uppercase tracking-widest px-4 py-2 border-[#3a2e1a] text-[#3a2e1a] hover:bg-[#3a2e1a] hover:text-[#f5efe1]"
        >
          Maybe
        </button>
        <button
          onClick={onTellMore}
          className="text-[10px] uppercase tracking-widest px-4 py-2 border-[#3a2e1a] text-[#3a2e1a] hover:bg-[#3a2e1a] hover:text-[#f5efe1]"
        >
          Tell me more
        </button>
        <button
          onClick={onDismiss}
          className="text-[10px] uppercase tracking-widest px-2 py-2 border-[#3a2e1a]/40 text-[#3a2e1a]/60 hover:bg-transparent hover:text-[#3a2e1a]"
          title="Dismiss"
        >
          ×
        </button>
      </div>
    </div>
  );
}
