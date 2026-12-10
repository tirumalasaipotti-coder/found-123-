import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, Sparkles, AlertCircle, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../services/api';
import {
  GeminiIdentificationResult,
  ITEM_CATEGORIES,
  ItemCategory,
} from '../types/models';
import { CameraCaptureUpload } from './CameraCaptureUpload';

interface ReportFormProps {
  type: 'lost' | 'found';
}

export function ReportForm({ type }: ReportFormProps) {
  const navigate = useNavigate();
  const isLost = type === 'lost';

  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<ItemCategory>('Other');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [characteristics, setCharacteristics] = useState('');
  const [privateDetails, setPrivateDetails] = useState('');
  const [color, setColor] = useState('');
  const [brand, setBrand] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('');
  const [location, setLocation] = useState('');
  const [coordinates, setCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [contactMethod, setContactMethod] = useState<'in_app' | 'email' | 'phone'>('in_app');
  const [allowShare, setAllowShare] = useState(true);

  const [aiNote, setAiNote] = useState('');
  const [aiConfirmed, setAiConfirmed] = useState(true);
  const [locLoading, setLocLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleAiIdentified = (res: GeminiIdentificationResult) => {
    setItemName(res.itemName);
    setCategory(res.category);
    setColor(res.color);
    setBrand(res.brand);
    setCharacteristics(res.characteristics);
    setDescription(res.description);
    setAiNote(res.confidenceNote);
    setAiConfirmed(false);
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser. Please enter the location manually.');
      return;
    }
    setLocLoading(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setCoordinates({ lat, lng });
        if (!location.trim()) {
          setLocation(`Near ${lat}, ${lng}`);
        }
        setLocLoading(false);
      },
      () => {
        setError('Location permission denied or unavailable. Please enter the location manually.');
        setLocLoading(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    if (itemName.trim().length < 2) {
      setError('Please enter a valid item name.');
      return;
    }
    if (description.trim().length < 5) {
      setError('Please provide a brief description (at least 5 characters).');
      return;
    }
    if (location.trim().length < 2) {
      setError(`Please enter where the item was ${isLost ? 'lost' : 'found'}.`);
      return;
    }
    if (!aiConfirmed) {
      setError('Please review and confirm the AI-suggested details before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ matchesFound: number }>('/reports', {
        method: 'POST',
        body: JSON.stringify({
          type,
          itemName: itemName.trim(),
          category,
          description: description.trim(),
          imageUrl,
          characteristics: characteristics.trim(),
          privateDetails: privateDetails.trim() || undefined,
          color: color.trim() || undefined,
          brand: brand.trim() || undefined,
          date,
          time,
          location: location.trim(),
          coordinates,
          contactPreference: {
            method: contactMethod,
            allowShareAfterVerification: allowShare,
          },
        }),
      });

      navigate(res.matchesFound > 0 ? '/matches' : '/history', {
        state: {
          banner: `${isLost ? 'Lost' : 'Found'} item reported successfully! ${
            res.matchesFound > 0
              ? `We found ${res.matchesFound} potential match(es).`
              : 'We will notify you when a potential match is detected.'
          }`,
        },
      });
    } catch (err) {
      setError((err as Error).message || 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            1. Item Photo &amp; Gemini AI Identification
          </h2>
          <p className="text-sm text-slate-500">
            Take a photo or upload an image. Gemini AI can suggest the item name, category, and visible traits.
          </p>
        </div>

        <CameraCaptureUpload
          imageUrl={imageUrl}
          onImageUploaded={setImageUrl}
          onAiIdentified={handleAiIdentified}
        />

        {aiNote && (
          <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-4 space-y-2">
            <div className="flex items-start gap-2 text-indigo-900 text-sm">
              <Sparkles className="h-4 w-4 mt-0.5 shrink-0 text-indigo-600" />
              <div>
                <p className="font-semibold">AI Identification Note</p>
                <p className="text-indigo-800">{aiNote}</p>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-indigo-900 cursor-pointer">
              <input
                type="checkbox"
                checked={aiConfirmed}
                onChange={(e) => setAiConfirmed(e.target.checked)}
                className="h-4 w-4 rounded border-indigo-300 text-indigo-600"
              />
              <span>I have reviewed and confirmed the AI-suggested item details below.</span>
            </label>
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
        <h2 className="text-lg font-semibold text-slate-900">2. Item Details</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="itemName" className="block text-sm font-medium text-slate-700 mb-1">
              Item Name *
            </label>
            <input
              id="itemName"
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="e.g., Black Leather Wallet, iPhone 15"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            />
          </div>

          <div>
            <label htmlFor="category" className="block text-sm font-medium text-slate-700 mb-1">
              Category *
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ItemCategory)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            >
              {ITEM_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="color" className="block text-sm font-medium text-slate-700 mb-1">
              Primary Color
            </label>
            <input
              id="color"
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="e.g., Matte Black, Navy Blue"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            />
          </div>

          <div>
            <label htmlFor="brand" className="block text-sm font-medium text-slate-700 mb-1">
              Brand / Model (if clearly known)
            </label>
            <input
              id="brand"
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g., Apple, Samsonite, Unidentifiable"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            />
          </div>
        </div>

        <div>
          <label htmlFor="description" className="block text-sm font-medium text-slate-700 mb-1">
            General Description *
          </label>
          <textarea
            id="description"
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the item's appearance, condition, and context..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
          />
        </div>

        <div>
          <label htmlFor="characteristics" className="block text-sm font-medium text-slate-700 mb-1">
            {isLost ? 'Additional Identifying Characteristics' : 'Visible Characteristics'}
          </label>
          <textarea
            id="characteristics"
            rows={2}
            value={characteristics}
            onChange={(e) => setCharacteristics(e.target.value)}
            placeholder="e.g., Sticker on back, small scratch near corner, blue keychain..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
          />
        </div>

        {!isLost && (
          <div>
            <label htmlFor="privateDetails" className="block text-sm font-medium text-slate-700 mb-1">
              Private Verification Details (Hidden from public listings)
            </label>
            <textarea
              id="privateDetails"
              rows={2}
              value={privateDetails}
              onChange={(e) => setPrivateDetails(e.target.value)}
              placeholder="Optional: Note hidden contents, engraving, or lock screen wallpaper to verify the real owner."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            />
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
        <h2 className="text-lg font-semibold text-slate-900">
          3. Date, Time, Location &amp; Contact
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="date" className="block text-sm font-medium text-slate-700 mb-1">
              {isLost ? 'Lost Date *' : 'Found Date *'}
            </label>
            <input
              id="date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            />
          </div>

          <div>
            <label htmlFor="time" className="block text-sm font-medium text-slate-700 mb-1">
              Approximate Time
            </label>
            <input
              id="time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            />
          </div>
        </div>

        <div>
          <label htmlFor="location" className="block text-sm font-medium text-slate-700 mb-1">
            {isLost ? 'Lost Location *' : 'Found Location *'}
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="location"
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Central Library 2nd Floor, Main Campus Bus Stop"
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            />
            <button
              type="button"
              onClick={handleDetectLocation}
              disabled={locLoading}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-700 text-sm font-medium hover:bg-slate-100 disabled:opacity-60"
            >
              <MapPin className="h-4 w-4 text-brand-600" />
              <span>{locLoading ? 'Detecting...' : 'Detect Location'}</span>
            </button>
          </div>
          {coordinates && (
            <p className="mt-1 text-xs text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Coordinates captured ({coordinates.lat}, {coordinates.lng}) for proximity matching.
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div>
            <label htmlFor="contactMethod" className="block text-sm font-medium text-slate-700 mb-1">
              Preferred Contact Method
            </label>
            <select
              id="contactMethod"
              value={contactMethod}
              onChange={(e) =>
                setContactMethod(e.target.value as 'in_app' | 'email' | 'phone')
              }
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
            >
              <option value="in_app">In-App Notifications Only (Recommended)</option>
              <option value="email">Email (Only after verification)</option>
              <option value="phone">Phone (Only after verification)</option>
            </select>
          </div>

          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={allowShare}
                onChange={(e) => setAllowShare(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
              />
              <span>Allow sharing contact info only after ownership is verified</span>
            </label>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60 transition-colors"
        >
          {submitting
            ? 'Submitting & Running AI Matching...'
            : isLost
              ? 'Submit Lost Item Report'
              : 'Submit Found Item Report'}
        </button>
      </div>
    </form>
  );
}
