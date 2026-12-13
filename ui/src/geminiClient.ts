import { t } from "./i18n";
import { analyzeLabelImage, type GeminiSend } from "./labelAi";

/** Nhận diện tem bằng Gemini gọi THẲNG từ trình duyệt bằng khóa cá nhân của người dùng (khóa chỉ ở trình duyệt này). Prompt và quy đổi ở labelAi.ts. */
export async function callGeminiClientSide(
  image: string,
  labelWidth: number,
  labelHeight: number,
  apiKey: string
): Promise<{ thought_process: string; objects: any[] }> {
  const send: GeminiSend = async (model, payload) => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      throw new Error(errorData.error?.message || `API error (${res.status})`);
    }
    return res.json();
  };
  return analyzeLabelImage(image, labelWidth, labelHeight, send, { t });
}
