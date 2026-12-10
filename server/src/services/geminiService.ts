import { GoogleGenAI, Type } from '@google/genai';
import { env, isGeminiConfigured } from '../config/env.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  GeminiIdentificationResult,
  ITEM_CATEGORIES,
  ItemCategory,
  ItemReport,
} from '../types/models.js';

let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new HttpError(
      503,
      'Gemini AI service is not configured. Set GEMINI_API_KEY on the server.'
    );
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return aiClient;
}

function normalizeCategory(raw: string): ItemCategory {
  const found = ITEM_CATEGORIES.find(
    (c) => c.toLowerCase() === raw.trim().toLowerCase()
  );
  return found ?? 'Other';
}

export async function identifyObjectFromImage(
  base64Data: string,
  mimeType: string
): Promise<GeminiIdentificationResult> {
  const ai = getAiClient();

  const prompt = `Analyze this image of a lost or found personal item.
Rules:
1. Only describe what is clearly visible in the image.
2. Do NOT invent serial numbers, hidden contents, or uncertain details.
3. For brand/model, state "Unidentifiable" if not clearly readable or recognizable.
4. Choose category strictly from: ${ITEM_CATEGORIES.join(', ')}.
5. Provide a concise, helpful general description and visible characteristics.`;

  try {
    const response = await ai.models.generateContent({
      model: env.geminiModel,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                data: base64Data,
                mimeType,
              },
            },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            itemName: { type: Type.STRING },
            category: { type: Type.STRING },
            color: { type: Type.STRING },
            brand: { type: Type.STRING },
            characteristics: { type: Type.STRING },
            description: { type: Type.STRING },
            confidenceNote: { type: Type.STRING },
          },
          required: [
            'itemName',
            'category',
            'color',
            'brand',
            'characteristics',
            'description',
            'confidenceNote',
          ],
        },
      },
    });

    const text = response.text;
    if (!text) {
      throw new Error('Empty response from Gemini API.');
    }

    const parsed = JSON.parse(text) as GeminiIdentificationResult;
    return {
      itemName: parsed.itemName || 'Unidentified Item',
      category: normalizeCategory(parsed.category || 'Other'),
      color: parsed.color || 'Unknown',
      brand: parsed.brand || 'Unidentifiable',
      characteristics: parsed.characteristics || '',
      description: parsed.description || '',
      confidenceNote:
        parsed.confidenceNote ||
        'Please review and confirm all AI-suggested details before submitting.',
    };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    console.error('[GeminiService] identifyObjectFromImage error:', err);
    throw new HttpError(
      502,
      'AI object identification is temporarily unavailable. You can enter item details manually.'
    );
  }
}

export interface GeminiComparisonResult {
  semanticScore: number; // 0-100
  visualSimilarityScore: number; // 0-100
  similarities: string[];
  differences: string[];
}

export async function compareReportsWithGemini(
  lost: ItemReport,
  found: ItemReport
): Promise<GeminiComparisonResult | null> {
  if (!isGeminiConfigured()) {
    return null;
  }

  try {
    const ai = getAiClient();
    const prompt = `Compare these two Lost & Found reports and evaluate whether they could be the same physical item.
Be objective and conservative. Do not claim certainty.

LOST REPORT:
- Name: ${lost.itemName}
- Category: ${lost.category}
- Color: ${lost.color || 'Not specified'}
- Brand: ${lost.brand || 'Not specified'}
- Description: ${lost.description}
- Characteristics: ${lost.characteristics}
- Location: ${lost.location}
- Date/Time: ${lost.date} ${lost.time}

FOUND REPORT:
- Name: ${found.itemName}
- Category: ${found.category}
- Color: ${found.color || 'Not specified'}
- Brand: ${found.brand || 'Not specified'}
- Description: ${found.description}
- Characteristics: ${found.characteristics}
- Location: ${found.location}
- Date/Time: ${found.date} ${found.time}

Return JSON with:
- semanticScore (0-100): how well the descriptions, names, colors, brands, and characteristics align.
- visualSimilarityScore (0-100): estimated visual similarity based on described appearance.
- similarities: array of 1-4 concise bullet strings describing matching traits.
- differences: array of 0-4 concise bullet strings describing discrepancies or missing info.`;

    const response = await ai.models.generateContent({
      model: env.geminiModel,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            semanticScore: { type: Type.NUMBER },
            visualSimilarityScore: { type: Type.NUMBER },
            similarities: { type: Type.ARRAY, items: { type: Type.STRING } },
            differences: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['semanticScore', 'visualSimilarityScore', 'similarities', 'differences'],
        },
      },
    });

    if (!response.text) return null;
    const parsed = JSON.parse(response.text) as GeminiComparisonResult;
    return {
      semanticScore: Math.min(100, Math.max(0, Number(parsed.semanticScore) || 0)),
      visualSimilarityScore: Math.min(100, Math.max(0, Number(parsed.visualSimilarityScore) || 0)),
      similarities: Array.isArray(parsed.similarities) ? parsed.similarities : [],
      differences: Array.isArray(parsed.differences) ? parsed.differences : [],
    };
  } catch (err) {
    console.warn('[GeminiService] compareReportsWithGemini fallback triggered:', (err as Error).message);
    return null;
  }
}

export async function generateVerificationQuestions(
  lost: ItemReport,
  found: ItemReport
): Promise<string[]> {
  const fallbackQuestions = [
    `What is a distinctive mark, scratch, sticker, or personal detail on this ${found.category.toLowerCase()} that is not visible in the listing?`,
    'What specific contents, accessories, or attachments were with the item when it was lost?',
    'Can you describe the exact area or circumstance where you last had the item, or provide proof of ownership?',
  ];

  if (!isGeminiConfigured()) {
    return fallbackQuestions;
  }

  try {
    const ai = getAiClient();
    const prompt = `Generate 3 specific ownership verification questions for a claimant trying to prove ownership of a found item.
IMPORTANT:
- Never reveal any hidden or private details in the questions themselves.
- Ask about non-public details (e.g., contents inside, lock screen, engraving, distinctive marks, purchase proof).

Item Category: ${found.category}
Public Found Item Name: ${found.itemName}
Public Description: ${found.description}
Lost Item Name: ${lost.itemName}`;

    const response = await ai.models.generateContent({
      model: env.geminiModel,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['questions'],
        },
      },
    });

    if (!response.text) return fallbackQuestions;
    const parsed = JSON.parse(response.text) as { questions: string[] };
    if (Array.isArray(parsed.questions) && parsed.questions.length >= 2) {
      return parsed.questions.slice(0, 4);
    }
    return fallbackQuestions;
  } catch (err) {
    console.warn('[GeminiService] generateVerificationQuestions fallback:', (err as Error).message);
    return fallbackQuestions;
  }
}
