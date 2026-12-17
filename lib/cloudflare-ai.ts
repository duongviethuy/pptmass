export const DEFAULT_CLOUDFLARE_AI_VISION_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
export const DEFAULT_CLOUDFLARE_AI_TEXT_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";

const AI_FETCH_TIMEOUT_MS = 60_000;

const ALLOWED_SONG_CATEGORIES = new Set([
  "Nhập lễ",
  "Đáp ca",
  "Alleluia",
  "Dâng lễ",
  "Hiệp lễ",
  "Kết lễ",
  "Chầu Thánh Thể",
]);

const ALLOWED_SONG_TOPICS = new Set([
  "Đức Mẹ",
  "Thánh Giuse",
  "Các Thánh",
  "Chúa Giêsu",
  "Lòng Chúa Thương Xót",
  "Mùa Vọng",
  "Mùa Giáng Sinh",
  "Mùa Chay",
  "Mùa Phục Sinh",
  "Thường Niên",
  "Cầu cho Tín hữu qua đời",
  "Khác",
]);

export type CloudflareAiConfig = {
  accountId: string;
  apiToken: string;
  visionModel: string;
  textModel: string;
};

export type CloudflareAiContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export type CloudflareAiMessage = {
  role: "system" | "user" | "assistant";
  content: string | CloudflareAiContentPart[];
};

export type AiExtractedSongPart = {
  kind: "verse" | "chorus" | "bridge";
  label: string;
  lyrics: string;
};

export type AiExtractedSong = {
  title: string | null;
  author: string | null;
  categories: string[];
  topics: string[];
  parts: AiExtractedSongPart[];
  model: string;
};

/**
 * Đọc cấu hình Cloudflare Workers AI từ biến môi trường server-side.
 * Dùng `CLOUDFLARE_ACCOUNT_ID` (hoặc tái sử dụng `R2_ACCOUNT_ID`) cùng `CLOUDFLARE_AI_API_TOKEN`.
 */
export function getCloudflareAiConfig(env: NodeJS.ProcessEnv = process.env): CloudflareAiConfig | null {
  const rawAccountId = (env.CLOUDFLARE_ACCOUNT_ID || env.R2_ACCOUNT_ID || "").trim();
  const apiToken = (env.CLOUDFLARE_AI_API_TOKEN || "").trim();
  if (!rawAccountId || !apiToken) return null;

  const accountId = rawAccountId
    .replace(/^https?:\/\//i, "")
    .replace(/\.r2\.cloudflarestorage\.com.*$/i, "")
    .replace(/^\/+|\/+$/g, "");

  return {
    accountId,
    apiToken,
    visionModel: (env.CLOUDFLARE_AI_VISION_MODEL || DEFAULT_CLOUDFLARE_AI_VISION_MODEL).trim(),
    textModel: (env.CLOUDFLARE_AI_TEXT_MODEL || DEFAULT_CLOUDFLARE_AI_TEXT_MODEL).trim(),
  };
}

export function isCloudflareAiConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return getCloudflareAiConfig(env) !== null;
}

/** Gọi Cloudflare Workers AI REST API (`POST /accounts/{accountId}/ai/run/{model}`) theo chuẩn chat messages. */
export async function runCloudflareAiChat(options: {
  messages: CloudflareAiMessage[];
  model?: string;
  maxTokens?: number;
  temperature?: number;
  env?: NodeJS.ProcessEnv;
}): Promise<{ text: string; model: string }> {
  const config = getCloudflareAiConfig(options.env);
  if (!config) {
    throw new Error(
      "Chưa cấu hình Cloudflare Workers AI (thiếu CLOUDFLARE_AI_API_TOKEN hoặc R2_ACCOUNT_ID trong .env.local).",
    );
  }

  const model = options.model ?? config.visionModel;
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(config.accountId)}/ai/run/${model}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: options.messages,
        max_tokens: options.maxTokens ?? 2048,
        temperature: options.temperature ?? 0.1,
      }),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => null)) as {
      success?: boolean;
      errors?: Array<{ code?: number; message?: string }>;
      result?: {
        response?: unknown;
        choices?: Array<{ message?: { content?: unknown } }>;
      };
    } | null;

    if (!response.ok || data?.success === false) {
      const apiMsg = data?.errors?.map((e) => e.message).filter(Boolean).join("; ");
      throw new Error(
        `Cloudflare Workers AI trả về lỗi HTTP ${response.status}${apiMsg ? `: ${apiMsg}` : ""}`,
      );
    }

    const rawContent =
      data?.result?.response ?? data?.result?.choices?.[0]?.message?.content ?? "";
    const text =
      typeof rawContent === "string"
        ? rawContent
        : rawContent && typeof rawContent === "object"
          ? JSON.stringify(rawContent)
          : "";

    if (!text.trim()) {
      throw new Error("Cloudflare Workers AI không trả về nội dung phân tích.");
    }

    return { text, model };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Quá thời gian chờ AI phân tích bản nhạc. Vui lòng thử lại.");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function extractFirstJsonObject(rawText: string): string | null {
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : rawText.trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  return candidate.slice(start, end + 1);
}

function normalizePartKind(rawKind: unknown, rawLabel: string): "verse" | "chorus" | "bridge" {
  const kindStr = typeof rawKind === "string" ? rawKind.trim().toLowerCase() : "";
  if (kindStr === "chorus" || kindStr === "dk" || kindStr === "điệp khúc") return "chorus";
  if (kindStr === "bridge" || kindStr === "coda" || kindStr === "kết") return "bridge";
  if (kindStr === "verse" || kindStr === "phiên khúc") return "verse";

  const labelLower = rawLabel.toLowerCase();
  if (/^(đk|dk|điệp khúc)\b/.test(labelLower)) return "chorus";
  if (/^(coda|kết|đoạn chuyển)\b/.test(labelLower)) return "bridge";
  return "verse";
}

function cleanLyricsText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[_]{2,}/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

/** Phân tích chuỗi JSON từ phản hồi Workers AI thành cấu trúc bài hát hợp lệ cho biểu mẫu `SongForm`. */
export function parseAiExtractedSongJson(rawText: string, model = DEFAULT_CLOUDFLARE_AI_VISION_MODEL): AiExtractedSong {
  const jsonSlice = extractFirstJsonObject(rawText);
  if (!jsonSlice) {
    throw new Error("AI không trả về dữ liệu JSON hợp lệ. Vui lòng thử lại.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonSlice);
  } catch {
    throw new Error("Không thể đọc dữ liệu phân tích từ AI. Vui lòng thử lại.");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Dữ liệu phân tích từ AI không đúng định dạng.");
  }

  const obj = parsed as Record<string, unknown>;
  const rawTitle = typeof obj.title === "string" ? obj.title.replace(/\s+/g, " ").trim() : "";
  const rawAuthor = typeof obj.author === "string" ? obj.author.replace(/\s+/g, " ").trim() : "";

  const categories = Array.isArray(obj.categories)
    ? obj.categories
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => ALLOWED_SONG_CATEGORIES.has(item))
    : [];

  const topics = Array.isArray(obj.topics)
    ? obj.topics
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => ALLOWED_SONG_TOPICS.has(item))
    : [];

  const rawParts = Array.isArray(obj.parts) ? obj.parts : [];
  let verseCount = 0;
  let chorusCount = 0;
  let bridgeCount = 0;

  const parts: AiExtractedSongPart[] = [];
  for (const item of rawParts) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const rawLyrics = typeof rec.lyrics === "string" ? cleanLyricsText(rec.lyrics) : "";
    if (!rawLyrics) continue;

    const rawLabel = typeof rec.label === "string" ? rec.label.replace(/\s+/g, " ").trim() : "";
    const kind = normalizePartKind(rec.kind, rawLabel);

    let label = rawLabel;
    if (!label) {
      if (kind === "verse") {
        verseCount += 1;
        label = `Phiên khúc ${verseCount}`;
      } else if (kind === "chorus") {
        chorusCount += 1;
        label = chorusCount === 1 ? "Điệp khúc" : `Điệp khúc ${chorusCount}`;
      } else {
        bridgeCount += 1;
        label = bridgeCount === 1 ? "Coda" : `Coda ${bridgeCount}`;
      }
    } else if (kind === "verse") {
      verseCount += 1;
    } else if (kind === "chorus") {
      chorusCount += 1;
    } else {
      bridgeCount += 1;
    }

    parts.push({ kind, label, lyrics: rawLyrics });
  }

  if (parts.length === 0) {
    throw new Error("AI chưa nhận diện được lời bài hát nào từ bản nhạc này.");
  }

  return {
    title: rawTitle || null,
    author: rawAuthor || null,
    categories: Array.from(new Set(categories)),
    topics: Array.from(new Set(topics)),
    parts,
    model,
  };
}

const SHEET_MUSIC_SYSTEM_PROMPT = `Bạn là hệ thống OCR & phân tích cấu trúc chuyên chép NGUYÊN VĂN lời từ bản nhạc Thánh ca Công giáo tiếng Việt (sheet music PDF).

QUY TẮC BẮT BUỘC (TUYỆT ĐỐI KHÔNG VI PHẠM):
1. CHỈ CHÉP NGUYÊN VĂN những chữ THỰC SỰ IN TRONG BẢN NHẠC. TUYỆT ĐỐI KHÔNG tự sáng tác, KHÔNG bịa thêm câu, KHÔNG tự điền lời theo trí nhớ, KHÔNG thêm phiên khúc không tồn tại.
2. Khi dữ liệu đã được gom thành từng [Khối k | ... | N dòng] theo tọa độ dọc y:
   - Mỗi Khối tương ứng với 1 cụm lời nằm dưới 1 khuông nhạc.
   - Khi nhiều phiên khúc (1., 2., 3.) xếp chồng trong cùng 1 Khối (Dòng 1, Dòng 2, Dòng 3):
     + Ghép tất cả "Dòng 1" qua các hệ khuông thành trọn vẹn "Phiên khúc 1".
     + Ghép tất cả "Dòng 2" qua các hệ khuông thành trọn vẹn "Phiên khúc 2".
     + Ghép tất cả "Dòng 3" qua các hệ khuông thành trọn vẹn "Phiên khúc 3".
     + Nối liền mạch từ cuối hệ trước với từ đầu hệ sau (ví dụ "Đất với trời" + "xe chữ đồng." -> "Đất với trời xe chữ đồng.").
     + KHÔNG BAO GIỜ trộn chữ giữa các dòng/phiên khúc khác nhau.
3. XỬ LÝ BẢN NHẠC HỢP XƯỚNG / NHIỀU BÈ / BÈ PHỤ HỌA (RẤT QUAN TRỌNG):
   - Nếu bản nhạc có ghi "Bè phụ họa", "Hòa âm", "Phối bè" hoặc mỗi hệ khuông có 2 Khối lời khác nhau xếp xen kẽ đều đặn (ví dụ Khối 1, 3, 5, 7 là lời chính và Khối 2, 4, 6, 8 là bè phụ họa / bè đối âm có nội dung khác hẳn):
     + CHỈ trích xuất trọn vẹn lời của BÈ CHÍNH (thường là Khối trên cùng của mỗi hệ khuông: Khối 1, 3, 5, 7..., khớp với lời bài hát chính/tác giả lời Việt).
     + BỎ QUA hoàn toàn bè phụ họa, TUYỆT ĐỐI KHÔNG trộn câu của bè phụ họa vào bè chính và KHÔNG tạo thêm phiên khúc trùng lặp từ bè phụ họa.
   - Nếu là bài hát có Điệp khúc (ĐK) + Phiên khúc (1., 2., 3.) nối tiếp nhau bình thường thì giữ đầy đủ cả Điệp khúc và các Phiên khúc.
4. Bỏ ký hiệu "ĐK.", "1.", "2.", "3." ở đầu mỗi đoạn, bỏ dấu gạch dưới kéo dài (___), bỏ ký hiệu hợp âm (C, Am7, Fmaj7...) và chỉ dẫn sắc thái (Sốt sắng, Vừa phải...). Giữ đúng dấu chấm, dấu phẩy và chữ hoa đầu câu như bản nhạc.
5. "title": Tên bài hát ở đầu trang (chính tả tiếng Việt có dấu chuẩn).
6. "author": Tên tác giả / nhạc sĩ (ưu tiên nhạc sĩ + lời Việt nếu có, bỏ chữ "Nhạc và lời:", "Sáng tác:"; để null nếu không thấy).
7. "categories": Chọn 1-2 mục phù hợp nhất CHỈ từ: ["Nhập lễ", "Đáp ca", "Alleluia", "Dâng lễ", "Hiệp lễ", "Kết lễ", "Chầu Thánh Thể"]. Nếu không rõ, trả [].
8. "topics": Chọn 0-2 mục phù hợp CHỈ từ: ["Đức Mẹ", "Thánh Giuse", "Các Thánh", "Chúa Giêsu", "Lòng Chúa Thương Xót", "Mùa Vọng", "Mùa Giáng Sinh", "Mùa Chay", "Mùa Phục Sinh", "Thường Niên", "Cầu cho Tín hữu qua đời", "Khác"].

CHỈ trả về duy nhất 1 JSON object hợp lệ đúng cấu trúc, không kèm giải thích ngoài JSON:
{"title": "...", "author": "...", "categories": [...], "topics": [...], "parts": [{"kind": "chorus|verse|bridge", "label": "...", "lyrics": "..."}]}`;

/** Kiểm tra xem văn bản trích xuất từ PDF vector có đủ sạch và đầy đủ để xử lý trực tiếp ở chế độ text-structured hay không. */
export function hasRichStructuredLyricText(extractedPageTexts?: string[]): boolean {
  if (!extractedPageTexts || extractedPageTexts.length === 0) return false;
  const combined = extractedPageTexts.join("\n");
  if (!combined.includes("[Khối ")) return false;
  // Đếm số từ tiếng Việt/Latin thực sự (bỏ tiêu đề [Khối ...] và [Thông tin ...])
  const contentOnly = combined
    .replace(/^\[[^\]]+\]$/gm, "")
    .replace(/^\s*Dòng \d+:\s*/gm, "");
  const words = contentOnly.match(/[A-Za-zÀ-ỹ]{2,}/g) ?? [];
  return words.length >= 25;
}

/**
 * Phân tích bản nhạc PDF bằng Cloudflare Workers AI:
 * - PDF vector có văn bản trích xuất theo khối `Δy` sạch: dùng chế độ text-structured (chính xác cao với bản hợp xướng nhiều bè, tránh nhiễu khuông nhạc).
 * - PDF scan (không có text layer): tự động dùng chế độ Vision với ảnh trang 200 PPI.
 */
export async function analyzeSongSheetWithAi(options: {
  pageImageDataUrls: string[];
  extractedPageTexts?: string[];
  fileName?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<AiExtractedSong> {
  if (options.pageImageDataUrls.length === 0) {
    throw new Error("Không có trang ảnh bản nhạc nào để phân tích.");
  }

  const textReferenceBlock = (options.extractedPageTexts ?? [])
    .map((text, idx) => (text.trim() ? `=== TRANG ${idx + 1} ===\n${text.trim()}` : ""))
    .filter(Boolean)
    .join("\n\n");

  const useTextStructuredMode = hasRichStructuredLyricText(options.extractedPageTexts);
  const config = getCloudflareAiConfig(options.env);

  if (useTextStructuredMode) {
    const prompt = [
      `Hãy phân tích và ghép nguyên văn lời bài hát${options.fileName ? ` (${options.fileName})` : ""} từ dữ liệu khối lời đã trích xuất chính xác theo tọa độ y dưới đây sang JSON.`,
      "Lưu ý: Nếu thấy 2 bè xen kẽ nhau theo cặp khối trên từng hệ khuông (ví dụ Khối 1-3-5-7 là Bè chính và Khối 2-4-6-8 là Bè phụ họa), CHỈ trích xuất trọn vẹn lời Bè chính và ghép đúng Dòng 1/2/3 qua các khối của Bè chính.",
      `\n${textReferenceBlock}`,
    ].join("\n");

    const { text, model } = await runCloudflareAiChat({
      messages: [
        { role: "system", content: SHEET_MUSIC_SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
      model: config?.textModel,
      maxTokens: 2500,
      temperature: 0,
      env: options.env,
    });

    return parseAiExtractedSongJson(text, model);
  }

  const instructionText = [
    `Hãy chép nguyên văn bản nhạc${options.fileName ? ` (${options.fileName})` : ""} gồm ${options.pageImageDataUrls.length} trang sau sang JSON. Tuyệt đối không bịa thêm bất kỳ từ nào không có trong bản nhạc.`,
    textReferenceBlock
      ? `\nVăn bản trích xuất tham chiếu theo từng khối y từ PDF:\n${textReferenceBlock}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const userContent: CloudflareAiContentPart[] = [
    { type: "text", text: instructionText },
    ...options.pageImageDataUrls.map((url) => ({
      type: "image_url" as const,
      image_url: { url },
    })),
  ];

  const { text, model } = await runCloudflareAiChat({
    messages: [
      { role: "system", content: SHEET_MUSIC_SYSTEM_PROMPT },
      { role: "user", content: userContent },
    ],
    maxTokens: 2500,
    temperature: 0,
    env: options.env,
  });

  return parseAiExtractedSongJson(text, model);
}

const PPTX_LYRICS_SYSTEM_PROMPT = `Bạn là trợ lý chuyên chuẩn hóa lời bài hát Thánh ca Công giáo tiếng Việt được trích xuất từ tệp PowerPoint (.pptx).

QUY TẮC BẮT BUỘC:
1. CHỈ SẮP XẾP VÀ LÀM SẠCH NGUYÊN VĂN những chữ đã có trong văn bản đầu vào. TUYỆT ĐỐI KHÔNG tự bịa thêm câu hay thêm lời không tồn tại.
2. Nhận diện và tách đúng từng phần riêng biệt dù người soạn slide viết theo kiểu nào ("1/", "1.", "2/", "ĐK:", "Điệp khúc:", viết dính hai đoạn trên cùng 1 slide, hoặc lặp lại Điệp khúc nhiều lần giữa các phiên khúc):
   - Tách rõ "Phiên khúc 1", "Phiên khúc 2", "Phiên khúc 3"..., "Điệp khúc", "Coda" (nếu có).
   - Bỏ các ký hiệu đầu đoạn thừa như "1/", "2/", "1.", "ĐK:", "ĐK." trong nội dung "lyrics".
   - Nếu Điệp khúc bị lặp lại giống hệt nhau ở nhiều slide, CHỈ GIỮ LẠI 1 phần "Điệp khúc" duy nhất (không trùng lặp).
3. "title": Tên bài hát chuẩn (viết hoa gọn đẹp, không lấy câu hát làm tiêu đề).
4. "author": Tên tác giả / nhạc sĩ nếu có trong slide (bỏ chữ "Sáng tác:", "Nhạc và lời:"); null nếu không có.
5. "categories": Chọn 1-2 mục phù hợp nhất CHỈ từ: ["Nhập lễ", "Đáp ca", "Alleluia", "Dâng lễ", "Hiệp lễ", "Kết lễ", "Chầu Thánh Thể"].
6. "topics": Chọn 0-2 mục phù hợp CHỈ từ: ["Đức Mẹ", "Thánh Giuse", "Các Thánh", "Chúa Giêsu", "Lòng Chúa Thương Xót", "Mùa Vọng", "Mùa Giáng Sinh", "Mùa Chay", "Mùa Phục Sinh", "Thường Niên", "Cầu cho Tín hữu qua đời", "Khác"].

CHỈ trả về duy nhất 1 JSON object hợp lệ:
{"title": "...", "author": "...", "categories": [...], "topics": [...], "parts": [{"kind": "chorus|verse|bridge", "label": "...", "lyrics": "..."}]}`;

/** Chuẩn hóa văn bản trích xuất từ tệp PowerPoint (.pptx) thành cấu trúc bài hát sạch, tách đúng đoạn & khử lặp Điệp khúc. */
export async function analyzeSongPptxTextWithAi(options: {
  rawBlocks: string[];
  suggestedTitle?: string;
  suggestedAuthor?: string;
  fileName?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<AiExtractedSong> {
  const joined = options.rawBlocks
    .map((block, idx) => `--- Đoạn ${idx + 1} ---\n${block.trim()}`)
    .filter((block) => block.length > 0)
    .join("\n\n");

  if (!joined.trim()) {
    throw new Error("Không có nội dung văn bản từ PowerPoint để phân tích.");
  }

  const userPrompt = [
    `Tên tệp PowerPoint: ${options.fileName || "bai-hat.pptx"}`,
    options.suggestedTitle ? `Tiêu đề gợi ý: ${options.suggestedTitle}` : "",
    options.suggestedAuthor ? `Tác giả gợi ý: ${options.suggestedAuthor}` : "",
    `\nVăn bản trích xuất từ các slide:\n${joined}`,
  ]
    .filter(Boolean)
    .join("\n");

  const config = getCloudflareAiConfig(options.env);
  const { text, model } = await runCloudflareAiChat({
    model: config?.textModel,
    messages: [
      { role: "system", content: PPTX_LYRICS_SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
    maxTokens: 2200,
    temperature: 0,
    env: options.env,
  });

  return parseAiExtractedSongJson(text, model);
}
