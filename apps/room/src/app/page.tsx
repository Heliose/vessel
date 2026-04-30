// The "front door" for someone who lands on the bare origin without a token. Intentionally minimal —
// a real card carries an unforgeable token. There's nothing for a stranger to do here.
export default function HomePage() {
  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="opacity-40 text-sm tracking-widest uppercase">vessel</div>
    </main>
  );
}
