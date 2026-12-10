import { Layout } from '../components/Layout';
import { ReportForm } from '../components/ReportForm';

export function ReportLostPage() {
  return (
    <Layout>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Report a Lost Item</h1>
          <p className="text-sm text-slate-600 mt-1">
            Provide clear details and an optional photo so our Gemini AI matching engine can locate potential matches.
          </p>
        </div>
        <ReportForm type="lost" />
      </div>
    </Layout>
  );
}
