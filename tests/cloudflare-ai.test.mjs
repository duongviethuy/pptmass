import assert from "node:assert/strict";
import { test } from "node:test";

const {
  DEFAULT_CLOUDFLARE_AI_VISION_MODEL,
  getCloudflareAiConfig,
  hasRichStructuredLyricText,
  parseAiExtractedSongJson,
} = await import("../lib/cloudflare-ai.ts");
const {
  formatStructuredLyricBlocks,
  isChordOnlyLine,
  stripInlineChordsFromLine,
} = await import("../lib/pdf-processor.ts");

test("getCloudflareAiConfig tái sử dụng R2_ACCOUNT_ID và trả null khi thiếu token", () => {
  assert.equal(getCloudflareAiConfig({}), null);
  assert.equal(getCloudflareAiConfig({ R2_ACCOUNT_ID: "acc-123" }), null);

  const cfg = getCloudflareAiConfig({
    R2_ACCOUNT_ID: "acc-123",
    CLOUDFLARE_AI_API_TOKEN: "token-xyz",
  });
  assert.ok(cfg);
  assert.equal(cfg.accountId, "acc-123");
  assert.equal(cfg.visionModel, DEFAULT_CLOUDFLARE_AI_VISION_MODEL);
});

test("parseAiExtractedSongJson tách đúng JSON trong markdown fence, lọc phân loại và chuẩn hóa lời", () => {
  const raw = `Đây là kết quả phân tích:
\`\`\`json
{
  "title": "Diễm Tình Ca 3",
  "author": "Thành Tâm",
  "categories": ["Hiệp lễ", "Không hợp lệ"],
  "topics": ["Đức Mẹ", "Linh tinh"],
  "parts": [
    { "kind": "chorus", "label": "Điệp khúc", "lyrics": "Chiều hôm nao tiếng hát bay cao.  \\nQuì bên nhau trước Đấng tối cao___" },
    { "kind": "verse", "label": "", "lyrics": "Tay đan tay nhịp bước đi trên đời." }
  ]
}
\`\`\``;

  const parsed = parseAiExtractedSongJson(raw);
  assert.equal(parsed.title, "Diễm Tình Ca 3");
  assert.equal(parsed.author, "Thành Tâm");
  assert.deepEqual(parsed.categories, ["Hiệp lễ"]);
  assert.deepEqual(parsed.topics, ["Đức Mẹ"]);
  assert.equal(parsed.parts.length, 2);
  assert.equal(parsed.parts[0].kind, "chorus");
  assert.equal(parsed.parts[0].lyrics, "Chiều hôm nao tiếng hát bay cao.\nQuì bên nhau trước Đấng tối cao");
  assert.equal(parsed.parts[1].label, "Phiên khúc 1");
});

test("parseAiExtractedSongJson báo lỗi rõ khi JSON hỏng hoặc không có lời", () => {
  assert.throws(() => parseAiExtractedSongJson("không có json"), /JSON hợp lệ/);
  assert.throws(() => parseAiExtractedSongJson('{"title":"A","parts":[]}'), /chưa nhận diện được lời/);
});

test("lọc dòng hợp âm thuần và hợp âm dính trong dòng lời", () => {
  assert.equal(isChordOnlyLine("C Em Am G G7"), true);
  assert.equal(isChordOnlyLine("D7 G Am7 Dm Ddim7"), true);
  assert.equal(isChordOnlyLine("1.Đêm thánh vô cùng"), false);
  assert.equal(stripInlineChordsFromLine("sâu. F#m7(b5) Này ơn thánh đã khởi đầu."), "sâu. Này ơn thánh đã khởi đầu.");
});

test("formatStructuredLyricBlocks tự tách bè phụ họa và ghép sẵn 3 phiên khúc bè chính cho bản hợp xướng 2 bè", () => {
  const formatted = formatStructuredLyricBlocks([
    { y: 27, text: "ĐÊM THÁNH VÔ CÙNG" },
    { y: 129, text: "C Em Am G G7" },
    { y: 176, text: "1.Đêm thánh vô cùng." },
    { y: 188, text: "2.Ôi Chúa thiên đàng." },
    { y: 251, text: "1.Bè phụ họa câu 1." },
    { y: 263, text: "2.Bè phụ họa câu 2." },
    { y: 344, text: "Đất với trời xe chữ đồng." },
    { y: 356, text: "Nhắp chén phiền vương phong trần." },
    { y: 418, text: "Bè phụ họa tiếp 1." },
    { y: 431, text: "Bè phụ họa tiếp 2." },
  ]);

  assert.match(formatted, /Bè chính đã ghép sẵn/);
  assert.match(formatted, /Phiên khúc 1: 1\.Đêm thánh vô cùng\. Đất với trời xe chữ đồng\./);
  assert.match(formatted, /Phiên khúc 2: 2\.Ôi Chúa thiên đàng\. Nhắp chén phiền vương phong trần\./);
  assert.doesNotMatch(formatted, /Bè phụ họa câu/);
  assert.doesNotMatch(formatted, /C Em Am/);
});

test("hasRichStructuredLyricText phân biệt PDF vector có khối lời với PDF scan trống", () => {
  assert.equal(hasRichStructuredLyricText([""]), false);
  assert.equal(
    hasRichStructuredLyricText([
      "[Khối 1 | Đã ghép sẵn]\n  Phiên khúc 1: Đêm thánh vô cùng giây phút tưng bừng đất với trời xe chữ đồng đêm nay Chúa Con thần thánh tôn thờ canh khuya giáng sinh trong chốn hang lừa ơn châu báu không bờ bến.",
    ]),
    true,
  );
});
