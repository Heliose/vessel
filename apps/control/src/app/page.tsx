import Link from "next/link";
import { db } from "@vessel/shared";
const { schema, getDb } = db;

export const dynamic = "force-dynamic";

export default function CompaniesPage() {
  const d = getDb();
  const companies = d.select().from(schema.companies).all();

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight mb-4">Companies</h1>

      <div className="rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead className="text-left text-neutral-500">
            <tr>
              <th className="py-2 px-4 font-medium">Display name</th>
              <th className="py-2 px-4 font-medium">Ticker</th>
              <th className="py-2 px-4 font-medium">Status</th>
              <th className="py-2 px-4 font-medium">Sourcing</th>
              <th className="py-2 px-4 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {companies.length === 0 && (
              <tr>
                <td colSpan={5} className="py-12 text-center text-neutral-500">
                  No companies yet. Run <code className="bg-neutral-100 px-2 py-0.5 rounded">npm run seed:shell</code>.
                </td>
              </tr>
            )}
            {companies.map((c) => (
              <tr key={c.id} className="border-t border-neutral-100">
                <td className="py-3 px-4 font-medium">{c.display_name}</td>
                <td className="py-3 px-4 text-neutral-600">{c.ticker ?? "—"}</td>
                <td className="py-3 px-4">
                  <StatusPill status={c.status} />
                </td>
                <td className="py-3 px-4 text-neutral-600 text-xs uppercase tracking-widest">
                  {c.data_sourcing_consent.replaceAll("_", " ")}
                </td>
                <td className="py-3 px-4 text-right">
                  <Link href={`/companies/${c.id}`} className="text-blue-700 hover:underline">
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const tone =
    status === "active" ? "bg-green-50 text-green-800 border-green-200" :
    status === "approved" ? "bg-blue-50 text-blue-800 border-blue-200" :
    status === "onboarded" ? "bg-amber-50 text-amber-800 border-amber-200" :
    "bg-neutral-50 text-neutral-700 border-neutral-200";
  return <span className={`text-[10px] uppercase tracking-widest px-2 py-1 rounded border ${tone}`}>{status}</span>;
}
