import { GoogleGenAI, Type } from "@google/genai";
import { AppState, Question, QuestionType } from "../types";

// ══════════════════════════════════════════════════════════════════════════════
// Schema dùng chung cho câu hỏi (MCQ / TF / SA)
// ══════════════════════════════════════════════════════════════════════════════
const buildQuestionSchema = (includeTikZ = false) => ({
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      id:           { type: Type.STRING },
      type:         { type: Type.STRING },
      difficulty:   { type: Type.STRING },
      content:      { type: Type.STRING },
      explanation:  { type: Type.STRING },
      correctAnswer:{ type: Type.STRING, nullable: true },
      ...(includeTikZ && {
        tikz: { type: Type.STRING, nullable: true, description: "Mã TikZ cho hình vẽ nếu có" },
      }),
      options: {
        type: Type.ARRAY,
        nullable: true,
        items: {
          type: Type.OBJECT,
          properties: {
            key:  { type: Type.STRING },
            text: { type: Type.STRING },
          },
        },
      },
      statements: {
        type: Type.ARRAY,
        nullable: true,
        items: {
          type: Type.OBJECT,
          properties: {
            id:        { type: Type.STRING },
            text:      { type: Type.STRING },
            isCorrect: { type: Type.BOOLEAN },
          },
        },
      },
    },
    required: ["id", "type", "difficulty", "content", "explanation"],
  },
});


// ══════════════════════════════════════════════════════════════════════════════
// TAB 1 – TẠO ĐỀ  (generateQuestions)
// Mục tiêu: Soạn câu hỏi mới hoàn toàn theo chủ đề, môn, lớp, dạng, độ khó.
// ══════════════════════════════════════════════════════════════════════════════
export const generateQuestions = async (
  config: AppState,
  apiKey: string,
  modelId = "gemini-3-flash-preview"
): Promise<Question[]> => {
  const ai = new GoogleGenAI({ apiKey });

  // ── Hướng dẫn riêng theo môn ─────────────────────────────────────────────
  let subjectGuide = "";

  if (["Lịch Sử", "GDKTPL"].includes(config.subject)) {
    subjectGuide = `
      HƯỚNG DẪN MÔN ${config.subject.toUpperCase()}:
      - KHÔNG tạo câu hỏi Trả lời ngắn.
      - Câu Đúng/Sai: trường 'content' BẮT BUỘC là đoạn TƯ LIỆU / TRÍCH DẪN lịch sử cụ thể,
        tiếp theo là câu lệnh: "Dựa vào đoạn tư liệu trên, các mệnh đề sau đây đúng hay sai?"
      - Câu trắc nghiệm ABCD bám sát sự kiện, nhân vật, ý nghĩa lịch sử.
    `;
  } else if (config.subject === "Địa Lý") {
    subjectGuide = `
      HƯỚNG DẪN MÔN ĐỊA LÝ:
      - Câu Đúng/Sai: trường 'content' là đoạn TƯ LIỆU, SỐ LIỆU hoặc mô tả BIỂU ĐỒ.
      - Câu Trả lời ngắn: tính toán (mật độ, tỉ lệ...) hoặc lý thuyết.
        correctAnswer TỐI ĐA 4 KÝ TỰ (ví dụ: "12,3", "-2,6", "123").
    `;
  } else if (["Toán", "Vật Lý", "Hóa Học", "Sinh Học"].includes(config.subject)) {
    subjectGuide = `
      HƯỚNG DẪN MÔN ${config.subject.toUpperCase()}:
      - Sử dụng LaTeX $...$ triệt để cho MỌI công thức, biểu thức, số đo.
      - Câu Trả lời ngắn: correctAnswer TỐI ĐA 4 KÝ TỰ.
        Nếu kết quả thập phân dài → làm tròn đến hàng phần mười (ví dụ: 12,34→12,3; 123,45→123).
      - Câu hỏi phải có tính tính toán cao, phản ánh đúng chương trình GDPT 2018.
    `;
  } else {
    subjectGuide = `
      HƯỚNG DẪN MÔN ${config.subject.toUpperCase()}:
      - KHÔNG tạo câu hỏi Trả lời ngắn.
      - Tập trung trắc nghiệm ABCD và Đúng/Sai 4 ý.
    `;
  }

  const systemInstruction = `
    VAI TRÒ: Bạn là chuyên gia soạn đề thi môn ${config.subject} theo chương trình GDPT 2018 của Việt Nam.
    NGÔN NGỮ: Tiếng Việt.

    QUY TẮC CHUNG:
    - Câu hỏi phải ĐA DẠNG, CHÍNH XÁC, bám sát nội dung chủ đề được yêu cầu.
    - Mỗi câu phải có trường 'explanation' trình bày lời giải/hướng dẫn đầy đủ.
    - Câu Đúng/Sai: gồm 4 ý a), b), c), d). Lời giải PHẢI xuống dòng cho từng ý:
        a) Đúng. Vì ...
        b) Sai. Vì ...
        c) Đúng. Vì ...
        d) Sai. Vì ...
    - Câu trắc nghiệm ABCD: có đúng 4 phương án A, B, C, D; correctAnswer là chữ cái (A/B/C/D).
    - Độ khó phải phản ánh đúng mức "${config.difficulty}" theo thang Bloom.

    ${subjectGuide}
  `;

  const userPrompt = `
    Tạo ${config.quantity} câu hỏi với thông số sau:
    - Môn: ${config.subject}
    - Lớp: ${config.grade}
    - Chủ đề / Bài học: ${config.topic}
    - Dạng câu hỏi: ${config.questionType}
    - Mức độ: ${config.difficulty}
    - Kèm lời giải chi tiết: ${config.includeExplanation ? "Có" : "Không (để trống explanation)"}
  `;

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: buildQuestionSchema(false),
        temperature: 0.25,
      },
    });

    const text = response.text;
    if (!text) throw new Error("AI không phản hồi");
    return JSON.parse(text) as Question[];
  } catch (error) {
    console.error("[Tab 1 – Tạo đề] API Error:", error);
    throw error;
  }
};


// ══════════════════════════════════════════════════════════════════════════════
// TAB 2 – TẠO BÀI TƯƠNG TỰ  (generateSimilarQuestions)
// Mục tiêu: Phân tích bài gốc (ảnh/text) → sinh câu hỏi cùng dạng, khác số liệu.
// ══════════════════════════════════════════════════════════════════════════════
export const generateSimilarQuestions = async (
  imageBase64: string | null,
  mimeType: string | null,
  problemText: string,
  config: AppState,
  includeTikZ: boolean,
  apiKey: string,
  modelId = "gemini-3-flash-preview"
): Promise<Question[]> => {
  const ai = new GoogleGenAI({ apiKey });

  // ── Hướng dẫn riêng theo môn ─────────────────────────────────────────────
  let subjectGuide = "";

  if (["Lịch Sử", "GDKTPL"].includes(config.subject)) {
    subjectGuide = `
      HƯỚNG DẪN MÔN ${config.subject.toUpperCase()}:
      - KHÔNG tạo câu hỏi Trả lời ngắn.
      - Giữ nguyên CẤU TRÚC dạng câu của bài gốc, chỉ thay đổi TƯ LIỆU / SỰ KIỆN / NHÂN VẬT tương đương.
      - Câu Đúng/Sai: 'content' phải là đoạn tư liệu mới, tiếp theo là "Dựa vào đoạn tư liệu trên, các mệnh đề sau đây đúng hay sai?"
    `;
  } else if (config.subject === "Địa Lý") {
    subjectGuide = `
      HƯỚNG DẪN MÔN ĐỊA LÝ:
      - Câu Đúng/Sai: tạo đoạn tư liệu / số liệu / biểu đồ MỚI cùng chủ đề địa lý.
      - Câu Trả lời ngắn: correctAnswer TỐI ĐA 4 KÝ TỰ.
    `;
  } else if (["Toán", "Vật Lý", "Hóa Học", "Sinh Học"].includes(config.subject)) {
    subjectGuide = `
      HƯỚNG DẪN MÔN ${config.subject.toUpperCase()}:
      - Giữ nguyên PHƯƠNG PHÁP GIẢI, chỉ thay đổi số liệu / hệ số / ngữ cảnh.
      - Dùng LaTeX $...$ cho mọi ký hiệu toán học.
      - Câu Trả lời ngắn: correctAnswer TỐI ĐA 4 KÝ TỰ (làm tròn nếu cần).
    `;
  } else {
    subjectGuide = `
      HƯỚNG DẪN MÔN ${config.subject.toUpperCase()}:
      - KHÔNG tạo câu hỏi Trả lời ngắn.
      - Tạo câu hỏi tương tự về nội dung / khái niệm, không sao chép nguyên xi.
    `;
  }

  const tikzGuide = includeTikZ
    ? `
      YÊU CẦU TikZ:
      - Nếu bài gốc có hình vẽ (hình học, đồ thị, sơ đồ), hãy sinh mã TikZ tương ứng cho từng câu hỏi mới.
      - Mã TikZ phải chính xác, bắt đầu bằng \\begin{tikzpicture} và kết thúc bằng \\end{tikzpicture}.
      - Đặt mã vào trường 'tikz' của JSON. Nếu không cần hình → để null.
    `
    : "Không cần sinh mã TikZ (để trường 'tikz' là null).";

  const systemInstruction = `
    VAI TRÒ: Bạn là chuyên gia phân tích và biến tấu đề thi môn ${config.subject} theo chương trình GDPT 2018 Việt Nam.
    NGÔN NGỮ: Tiếng Việt.

    NHIỆM VỤ:
    1. Đọc kỹ bài toán / câu hỏi GỐC được cung cấp (qua ảnh hoặc văn bản).
    2. Nhận diện: dạng bài, phương pháp giải, cấu trúc câu hỏi, mức độ.
    3. Tạo ra ${config.quantity} câu hỏi TƯƠNG TỰ:
       - Giữ nguyên dạng bài và phương pháp giải.
       - Thay đổi số liệu, hệ số, ngữ cảnh để bài không trùng lặp.
       - Đảm bảo bài mới vẫn có nghĩa và giải được.

    QUY TẮC CHUNG:
    - Câu Đúng/Sai: 4 ý a, b, c, d. Lời giải từng ý xuống dòng riêng.
    - Câu ABCD: 4 phương án A, B, C, D; correctAnswer là chữ cái.
    - Mỗi câu có 'explanation' đầy đủ, trình bày từng bước.

    ${subjectGuide}
    ${tikzGuide}
  `;

  const userPrompt = `
    Phân tích bài gốc dưới đây và tạo ${config.quantity} câu hỏi tương tự:
    - Môn: ${config.subject} | Lớp: ${config.grade}
    - Dạng câu hỏi mong muốn: ${config.questionType}
    - Mức độ: ${config.difficulty}
    - Kèm lời giải: ${config.includeExplanation ? "Có" : "Không (để trống explanation)"}
    ${problemText ? `\nNỘI DUNG BÀI GỐC:\n${problemText}` : ""}
  `;

  const parts: any[] = [{ text: userPrompt }];
  if (imageBase64 && mimeType) {
    parts.push({ inlineData: { mimeType, data: imageBase64 } });
  }

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: buildQuestionSchema(includeTikZ),
        temperature: 0.4,
      },
    });

    const text = response.text;
    if (!text) throw new Error("AI không phản hồi");
    return JSON.parse(text) as Question[];
  } catch (error) {
    console.error("[Tab 2 – Tạo bài tương tự] API Error:", error);
    throw error;
  }
};


// ══════════════════════════════════════════════════════════════════════════════
// TAB 2 – Helper: Tạo mã TikZ từ ảnh  (generateTikZCode)
// ══════════════════════════════════════════════════════════════════════════════
export const generateTikZCode = async (
  imageBase64: string,
  mimeType: string,
  apiKey: string,
  modelId = "gemini-3-flash-preview"
): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey });

  const systemInstruction = `
    VAI TRÒ: Bạn là chuyên gia LaTeX/TikZ.
    NHIỆM VỤ: Chuyển đổi hình ảnh hình học / đồ thị thành mã TikZ chính xác và đẹp mắt.
    YÊU CẦU:
    - Chỉ trả về mã TikZ thuần túy, KHÔNG kèm lời dẫn, giải thích hay markdown.
    - Bắt đầu bằng \\begin{tikzpicture} và kết thúc bằng \\end{tikzpicture}.
    - Đảm bảo mã có thể compile được trực tiếp với gói tikz chuẩn.
  `;

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: [{
        role: "user",
        parts: [
          { text: "Chuyển hình ảnh này thành mã TikZ chính xác." },
          { inlineData: { mimeType, data: imageBase64 } },
        ],
      }],
      config: {
        systemInstruction,
        temperature: 0.1,
      },
    });

    return response.text || "Không thể tạo mã TikZ.";
  } catch (error) {
    console.error("[Tab 2 – TikZ] API Error:", error);
    throw error;
  }
};


// ══════════════════════════════════════════════════════════════════════════════
// TAB 3 – GIẢI TOÁN  (solveMathProblem)
// Mục tiêu: Giải chi tiết từng bước bài toán / bài tập được cung cấp.
// ══════════════════════════════════════════════════════════════════════════════
export const solveMathProblem = async (
  imageBase64: string | null,
  mimeType: string | null,
  problemText: string,
  apiKey: string,
  modelId = "gemini-3-flash-preview"
): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey });

  const systemInstruction = `
    VAI TRÒ: Bạn là giáo viên dạy Toán / Vật Lý / Hóa Học / Sinh Học giỏi ở Việt Nam.
    NGÔN NGỮ: Tiếng Việt.

    NHIỆM VỤ: Giải chi tiết bài tập được cung cấp theo các bước sau:
    1. ĐỌC ĐỀ: Tóm tắt đề bài, ghi rõ dữ kiện và yêu cầu.
    2. PHÂN TÍCH: Xác định dạng bài, công thức / định lý cần dùng.
    3. GIẢI: Trình bày từng bước lập luận rõ ràng, đánh số bước.
    4. KẾT QUẢ: In đậm đáp án cuối cùng.
    5. LƯU Ý (nếu có): Các lỗi thường gặp hoặc mở rộng bài toán.

    ĐỊNH DẠNG:
    - Dùng LaTeX $...$ cho mọi ký hiệu, công thức, biểu thức toán học.
    - Mỗi bước trên một dòng riêng, dễ theo dõi.
    - Ngôn ngữ giải thích rõ ràng, phù hợp học sinh THPT.
  `;

  const parts: any[] = [];
  if (problemText) parts.push({ text: `ĐỀ BÀI:\n${problemText}` });
  if (imageBase64 && mimeType) {
    parts.push({ inlineData: { mimeType, data: imageBase64 } });
  }
  parts.push({ text: "Hãy giải chi tiết bài tập trên theo đúng cấu trúc được yêu cầu." });

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction,
        temperature: 0.15,
      },
    });

    return response.text || "Không thể giải bài tập này.";
  } catch (error) {
    console.error("[Tab 3 – Giải toán] API Error:", error);
    throw error;
  }
};
