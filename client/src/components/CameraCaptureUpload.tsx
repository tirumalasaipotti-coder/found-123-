import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { GeminiIdentificationResult } from '../types/models';

interface CameraCaptureUploadProps {
  imageUrl: string;
  onImageUploaded: (url: string) => void;
  onAiIdentified?: (result: GeminiIdentificationResult) => void;
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_RAW_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

async function compressImageFile(file: Blob): Promise<{ blob: Blob; base64: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1280;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not process image.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Image compression failed.'));
            return;
          }
          resolve({ blob, base64: dataUrl });
        },
        'image/jpeg',
        0.82
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load selected image.'));
    };
    img.src = objectUrl;
  });
}

export function CameraCaptureUpload({
  imageUrl,
  onImageUploaded,
  onAiIdentified,
}: CameraCaptureUploadProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>(imageUrl || '');
  const [compressedBase64, setCompressedBase64] = useState<string>('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('');

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const openCamera = async () => {
    setError('');
    setStatusMsg('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera API is not supported in this browser. Please upload from gallery.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setError(
        'Camera permission was denied or no camera was found. You can still upload an image from your gallery.'
      );
      stopCameraStream();
    }
  };

  const processAndUploadBlob = async (rawBlob: Blob) => {
    setError('');
    setStatusMsg('');

    try {
      const { base64 } = await compressImageFile(rawBlob);
      setPreviewUrl(base64);
      setCompressedBase64(base64);
      setUploadProgress(35);

      try {
        const res = await apiRequest<{ imageUrl: string }>('/uploads', {
          method: 'POST',
          body: JSON.stringify({
            imageBase64: base64,
            mimeType: 'image/jpeg',
          }),
        });
        setUploadProgress(100);
        setPreviewUrl(res.imageUrl);
        onImageUploaded(res.imageUrl);
        setStatusMsg('Image uploaded securely to Firebase Storage.');
        setTimeout(() => setUploadProgress(null), 400);
      } catch {
        setUploadProgress(null);
        setStatusMsg('Image ready locally (Firebase Storage not configured on server).');
      }
    } catch (err) {
      setUploadProgress(null);
      setError((err as Error).message || 'Could not process image.');
    }
  };

  const capturePhoto = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stopCameraStream();

    canvas.toBlob(
      async (blob) => {
        if (blob) {
          await processAndUploadBlob(blob);
        }
      },
      'image/jpeg',
      0.9
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.has(file.type)) {
      setError('Invalid file type. Please choose a JPEG, PNG, or WebP image.');
      return;
    }

    if (file.size > MAX_RAW_SIZE_BYTES) {
      setError('File is too large (max 10 MB). Please choose a smaller image.');
      return;
    }

    await processAndUploadBlob(file);
  };

  const handleRemoveImage = () => {
    setPreviewUrl('');
    setCompressedBase64('');
    setStatusMsg('');
    setError('');
    onImageUploaded('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleIdentifyWithAi = async () => {
    if (!compressedBase64) {
      setError('Please capture or upload a new photo first to analyze with Gemini AI.');
      return;
    }
    setAiLoading(true);
    setError('');
    try {
      const data = await apiRequest<{ identification: GeminiIdentificationResult }>(
        '/ai/identify',
        {
          method: 'POST',
          body: JSON.stringify({
            imageBase64: compressedBase64,
            mimeType: 'image/jpeg',
          }),
        }
      );
      onAiIdentified?.(data.identification);
      setStatusMsg('Gemini AI suggestions applied! Please review and confirm the fields below.');
    } catch (err) {
      setError((err as Error).message || 'AI identification failed.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={openCamera}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 transition-colors"
        >
          <Camera className="h-4 w-4" />
          <span>Take Photo</span>
        </button>

        <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer transition-colors">
          <Upload className="h-4 w-4" />
          <span>Upload from Gallery</span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        {previewUrl && onAiIdentified && compressedBase64 && (
          <button
            type="button"
            disabled={aiLoading}
            onClick={handleIdentifyWithAi}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-60 transition-colors"
          >
            <Sparkles className="h-4 w-4" />
            <span>{aiLoading ? 'Analyzing with Gemini...' : 'Identify with Gemini AI'}</span>
          </button>
        )}
      </div>

      {cameraOpen && (
        <div className="rounded-2xl overflow-hidden border border-slate-300 bg-slate-900 p-3 space-y-3">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full max-h-80 object-contain rounded-xl bg-black"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={stopCameraStream}
              className="px-4 py-2 rounded-lg bg-slate-700 text-white text-sm font-medium hover:bg-slate-600"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={capturePhoto}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700"
            >
              Capture Photo
            </button>
          </div>
        </div>
      )}

      {uploadProgress !== null && (
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-slate-600">
            <span>Uploading image...</span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
            <div
              className="bg-brand-600 h-2 transition-all"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {previewUrl && !cameraOpen && (
        <div className="relative rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <img
            src={previewUrl}
            alt="Selected item preview"
            className="max-h-64 w-full object-contain rounded-xl"
          />
          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={openCamera}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retake</span>
            </button>
            <button
              type="button"
              onClick={handleRemoveImage}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-50 border border-red-200 text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remove</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
    </div>
  );
}
