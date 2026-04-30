import { db, desc } from "@vessel/shared";
const { schema, getDb } = db;

export const dynamic = "force-dynamic";

export default function AuditPage() {
  const events = getDb().select().from(schema.events).orderBy(desc(schema.events.occurred_at)).limit(200).all();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Audit</h1>
      <div className="rounded-lg border border-neutral-200 bg-white p-5">
        <table className="w-full text-xs font-mono">
          <thead>
            <tr className="text-left text-neutral-500 uppercase">
              <th className="py-2 pr-3">When</th>
              <th className="py-2 pr-3">Actor</th>
              <th className="py-2 pr-3">Action</th>
              <th className="py-2 pr-3">Target</th>
              <th className="py-2 pr-3">Payload</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className="border-t border-neutral-100 align-top">
                <td className="py-2 pr-3 text-neutral-500">{e.occurred_at}</td>
                <td className="py-2 pr-3">{e.actor}</td>
                <td className="py-2 pr-3 text-blue-700">{e.action}</td>
                <td className="py-2 pr-3">{e.target_type}:{e.target_id.slice(0, 10)}</td>
                <td className="py-2 pr-3 text-neutral-600">{e.payload ? JSON.stringify(e.payload) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
