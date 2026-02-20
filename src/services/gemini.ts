import { GoogleGenAI, Type, ThinkingLevel, Modality } from "@google/genai";

export const getAI = () => {
  const key = process.env.API_KEY || process.env.GEMINI_API_KEY || "";
  return new GoogleGenAI({ apiKey: key });
};

export const CHAT_MODEL = "gemini-3.1-pro-preview";
export const SEARCH_MODEL = "gemini-3-flash-preview";
export const IMAGE_MODEL = "gemini-3-pro-image-preview";
export const VOICE_MODEL = "gemini-2.5-flash-native-audio-preview-09-2025";
export const TTS_MODEL = "gemini-2.5-flash-preview-tts";

declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  type?: "text" | "image" | "search";
  imageUrl?: string;
  groundingMetadata?: any;
}

export async function generateChatResponseStream(prompt: string, history: any[] = []) {
  const ai = getAI();
  const chat = ai.chats.create({
    model: CHAT_MODEL,
    history: history,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH }
    }
  });

  const result = await chat.sendMessageStream({ message: prompt });
  return result;
}

export async function generateChatResponse(prompt: string, history: any[] = []) {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: CHAT_MODEL,
    contents: [...history, { role: "user", parts: [{ text: prompt }] }],
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH }
    }
  });
  return response;
}

export async function searchWeb(prompt: string) {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: SEARCH_MODEL,
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      tools: [{ googleSearch: {} }],
    },
  });
  return response;
}

export async function generateImage(prompt: string, aspectRatio: string = "1:1", imageSize: "1K" | "2K" | "4K" = "1K") {
  const ai = getAI();
  try {
    const response = await ai.models.generateContent({
      model: IMAGE_MODEL,
      contents: {
        parts: [{ text: prompt }],
      },
      config: {
        imageConfig: {
          aspectRatio: aspectRatio as any,
          imageSize,
        },
      },
    });

    let imageUrl = "";
    const candidates = response.candidates || [];
    if (candidates.length > 0) {
      for (const part of candidates[0].content?.parts || []) {
        if (part.inlineData) {
          imageUrl = `data:image/png;base64,${part.inlineData.data}`;
          break;
        }
      }
    }

    if (!imageUrl) {
      throw new Error("Изображение не было сгенерировано. Возможно, запрос нарушает правила безопасности или требуется платный API ключ.");
    }

    return imageUrl;
  } catch (error: any) {
    console.error("Image generation error:", error);
    throw error;
  }
}
