import { Layout } from '../components/Layout';
import { ReportForm } from '../components/ReportForm';

export function ReportFoundPage() {
  return (
    <Layout>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Report a Found Item</h1>
          <p className="text-sm text-slate-600 mt-1">
            Upload a photo and keep sensitive identifying details private so the true owner can verify ownership.
          </p>
        </div>
        <ReportForm type="found" />
      </div>
    </Layout>
  );
}
