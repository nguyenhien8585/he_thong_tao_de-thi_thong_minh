
import { GoogleGenAI, Type } from "@google/genai";
import { AppState, Question, QuestionType } from "../types";

export const generateQuestions = async (config: AppState, apiKey: string, modelId: string = "gemini-3-flash-preview"): Promise<Question[]> => {
  // Khởi tạo AI với key được truyền vào
  const ai = new GoogleGenAI({ apiKey });

  let specificInstructions = "";
  
  const shortAnswerConstraint = `
    ĐẶC BIỆT QUAN TRỌNG - TRẢ LỜI NGẮN (SA): 
    - Đáp án (correctAnswer) PHẢI TỐI ĐA 4 KÝ TỰ (bao gồm cả dấu ',', dấu '-').
    - Nếu kết quả là số thập phân dài: BẮT BUỘC làm tròn đến hàng phần mười (1 chữ số sau dấu phẩy) hoặc số nguyên sao cho tổng độ dài không quá 4 ký tự.
    - Ví dụ: 12,34 -> 12,3; 123,45 -> 123; -2,56 -> -2,6.
    - Nội dung câu hỏi SA có thể là TÍNH TOÁN hoặc LÝ THUYẾT (nhưng đáp án lý thuyết phải cực ngắn, dưới 4 ký tự).
  `;

  if (["Lịch Sử", "GDKTPL"].includes(config.subject)) {
    specificInstructions = `
      - KHÔNG tạo câu hỏi Trả lời ngắn.
      - Với câu hỏi ĐÚNG/SAI: Phần 'content' BẮT BUỘC phải là một đoạn TƯ LIỆU trích dẫn hoặc thông tin lịch sử cụ thể. 
      - Sau đoạn tư liệu, đặt câu hỏi: "Dựa vào đoạn tư liệu trên, các mệnh đề sau đây đúng hay sai?"
    `;
  } else if (config.subject === "Địa Lý") {
    specificInstructions = `
      - Với câu hỏi ĐÚNG/SAI: Phần 'content' phải là đoạn văn TƯ LIỆU, SỐ LIỆU hoặc mô tả BIỂU ĐỒ.
      - Với câu hỏi TRẢ LỜI NGẮN: Có thể là bài tập tính toán (mật độ, tỉ lệ...) hoặc lý thuyết. ${shortAnswerConstraint}
    `;
  } else if (["Toán", "Vật Lý", "Hóa Học", "Sinh Học"].includes(config.subject)) {
    specificInstructions = `
      - Chấp nhận Trả lời ngắn. ${shortAnswerConstraint}
      - Sử dụng Latex $...$ triệt để cho công thức.
    `;
  } else {
    specificInstructions = "KHÔNG tạo câu hỏi Trả lời ngắn. Tập trung vào trắc nghiệm ABCD và Đúng/Sai (ý a, b, c, d).";
  }

  const systemInstruction = `
    Bạn là chuyên gia soạn đề thi GDPT 2018 Việt Nam cho môn ${config.subject}.
    Ngôn ngữ: Tiếng Việt.
    Latex: Sử dụng $...$ cho công thức.
    
    CẤU TRÚC ĐÚNG/SAI: 
    - Mỗi câu hỏi gồm 4 ý a), b), c), d).
    - LỜI GIẢI (explanation) cho câu Đúng/Sai: Phải trình bày RÕ RÀNG, BẮT BUỘC xuống dòng cho từng ý.
      VD ĐỊNH DẠNG LỜI GIẢI:
      a) Đúng. Vì...
      b) Sai. Vì...
      c) Đúng. Vì...
      d) Sai. Vì...
    
    ${specificInstructions}
  `;

  const questionSchema = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        type: { type: Type.STRING },
        difficulty: { type: Type.STRING },
        content: { type: Type.STRING },
        explanation: { type: Type.STRING },
        correctAnswer: { type: Type.STRING, nullable: true },
        options: {
          type: Type.ARRAY,
          nullable: true,
          items: {
            type: Type.OBJECT,
            properties: {
              key: { type: Type.STRING },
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
              id: { type: Type.STRING },
              text: { type: Type.STRING },
              isCorrect: { type: Type.BOOLEAN },
            },
          },
        },
      },
      required: ["id", "type", "difficulty", "content", "explanation"],
    },
  };

  const userPrompt = `Tạo ${config.quantity} câu hỏi môn ${config.subject} lớp ${config.grade}, chủ đề: ${config.topic}, mức độ ${config.difficulty}, dạng: ${config.questionType}.`;

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: userPrompt,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: questionSchema,
        temperature: 0.2,
      },
    });

    const text = response.text;
    if (!text) throw new Error("AI không phản hồi");
    

    return JSON.parse(text) as Question[];
  } catch (error) {
    console.error("API Error:", error);
    throw error;
  }
};

export const generateSimilarQuestions = async (
  imageBase64: string | null,
  mimeType: string | null,
  problemText: string,
  config: AppState,
  includeTikZ: boolean,
  apiKey: string,
  modelId: string = "gemini-3-flash-preview"
): Promise<Question[]> => {
  const ai = new GoogleGenAI({ apiKey });

  let specificInstructions = "";
  
  const shortAnswerConstraint = `
    ĐẶC BIỆT QUAN TRỌNG - TRẢ LỜI NGẮN (SA): 
    - Đáp án (correctAnswer) PHẢI TỐI ĐA 4 KÝ TỰ (bao gồm cả dấu ',', dấu '-').
    - Nếu kết quả là số thập phân dài: BẮT BUỘC làm tròn đến hàng phần mười (1 chữ số sau dấu phẩy) hoặc số nguyên sao cho tổng độ dài không quá 4 ký tự.
    - Ví dụ: 12,34 -> 12,3; 123,45 -> 123; -2,56 -> -2,6.
    - Nội dung câu hỏi SA có thể là TÍNH TOÁN hoặc LÝ THUYẾT (nhưng đáp án lý thuyết phải cực ngắn, dưới 4 ký tự).
  `;

  if (["Lịch Sử", "GDKTPL"].includes(config.subject)) {
    specificInstructions = `
      - KHÔNG tạo câu hỏi Trả lời ngắn.
      - Với câu hỏi ĐÚNG/SAI: Phần 'content' BẮT BUỘC phải là một đoạn TƯ LIỆU trích dẫn hoặc thông tin lịch sử cụ thể. 
      - Sau đoạn tư liệu, đặt câu hỏi: "Dựa vào đoạn tư liệu trên, các mệnh đề sau đây đúng hay sai?"
    `;
  } else if (config.subject === "Địa Lý") {
    specificInstructions = `
      - Với câu hỏi ĐÚNG/SAI: Phần 'content' phải là đoạn văn TƯ LIỆU, SỐ LIỆU hoặc mô tả BIỂU ĐỒ.
      - Với câu hỏi TRẢ LỜI NGẮN: Có thể là bài tập tính toán (mật độ, tỉ lệ...) hoặc lý thuyết. ${shortAnswerConstraint}
    `;
  } else if (["Toán", "Vật Lý", "Hóa Học", "Sinh Học"].includes(config.subject)) {
    specificInstructions = `
      - Chấp nhận Trả lời ngắn. ${shortAnswerConstraint}
      - Sử dụng Latex $...$ triệt để cho công thức.
    `;
  } else {
    specificInstructions = "KHÔNG tạo câu hỏi Trả lời ngắn. Tập trung vào trắc nghiệm ABCD và Đúng/Sai (ý a, b, c, d).";
  }

  const tikzInstruction = includeTikZ 
    ? `
    - NẾU bài toán có hình vẽ (hình học, đồ thị...), hãy sinh mã TikZ tương ứng cho TỪNG câu hỏi mới được tạo ra.
    - Mã TikZ phải chính xác, đẹp, đặt trong trường 'tikz' của JSON.
    - Chỉ sinh mã TikZ, không kèm lời dẫn.
    ` 
    : "";

  const systemInstruction = `
    Bạn là chuyên gia soạn đề thi GDPT 2018 Việt Nam.
    Nhiệm vụ: Phân tích đề bài được cung cấp (qua ảnh hoặc văn bản), nhận diện dạng bài, chủ đề và độ khó. Sau đó tạo ra các câu hỏi TƯƠNG TỰ (cùng dạng, cùng phương pháp giải nhưng thay số liệu hoặc ngữ cảnh).
    
    Ngôn ngữ: Tiếng Việt.
    Latex: Sử dụng $...$ cho công thức.
    
    CẤU TRÚC ĐÚNG/SAI: 
    - Mỗi câu hỏi gồm 4 ý a), b), c), d).
    - LỜI GIẢI (explanation) cho câu Đúng/Sai: Phải trình bày RÕ RÀNG, BẮT BUỘC xuống dòng cho từng ý.
    
    ${specificInstructions}
    ${tikzInstruction}
  `;

  const questionSchema = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        type: { type: Type.STRING },
        difficulty: { type: Type.STRING },
        content: { type: Type.STRING },
        explanation: { type: Type.STRING },
        correctAnswer: { type: Type.STRING, nullable: true },
        tikz: { type: Type.STRING, nullable: true, description: "Mã TikZ cho hình vẽ nếu có" },
        options: {
          type: Type.ARRAY,
          nullable: true,
          items: {
            type: Type.OBJECT,
            properties: {
              key: { type: Type.STRING },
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
              id: { type: Type.STRING },
              text: { type: Type.STRING },
              isCorrect: { type: Type.BOOLEAN },
            },
          },
        },
      },
      required: ["id", "type", "difficulty", "content", "explanation"],
    },
  };

  const userPrompt = `Hãy tạo ${config.quantity} câu hỏi tương tự như bài tập được cung cấp.
  Môn học: ${config.subject}, Lớp: ${config.grade}.
  Dạng câu hỏi mong muốn: ${config.questionType}.
  Mức độ: ${config.difficulty}.
  ${problemText ? `Nội dung bài tập gốc: ${problemText}` : ""}
  ${includeTikZ ? "YÊU CẦU: Sinh mã TikZ cho hình vẽ của các câu hỏi mới (nếu cần thiết)." : ""}
  `;

  const parts: any[] = [{ text: userPrompt }];
  if (imageBase64 && mimeType) {
    parts.push({
      inlineData: {
        mimeType: mimeType,
        data: imageBase64,
      },
    });
  }

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: [
        {
          role: "user",
          parts: parts,
        },
      ],
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: questionSchema,
        temperature: 0.2,
      },
    });

    const text = response.text;
    if (!text) throw new Error("AI không phản hồi");
    
    return JSON.parse(text) as Question[];
  } catch (error) {
    console.error("API Error:", error);
    throw error;
  }
};

export const generateTikZCode = async (
  imageBase64: string,
  mimeType: string,
  apiKey: string,
  modelId: string = "gemini-3-flash-preview"
): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey });
  
  const systemInstruction = `
    Bạn là chuyên gia LaTeX và TikZ. Nhiệm vụ của bạn là chuyển đổi hình ảnh hình học hoặc đồ thị được cung cấp thành mã TikZ code chính xác và đẹp mắt.
    Chỉ trả về mã TikZ, không cần lời dẫn. Bắt đầu bằng \\begin{tikzpicture} và kết thúc bằng \\end{tikzpicture}.
  `;

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: [
        {
          role: "user",
          parts: [
            { text: "Hãy sinh mã TikZ mô tả chính xác hình ảnh này." },
            {
              inlineData: {
                mimeType: mimeType,
                data: imageBase64,
              },
            },
          ],
        },
      ],
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.1,
      },
    });

    return response.text || "Không thể tạo mã TikZ.";
  } catch (error) {
    console.error("TikZ Gen Error:", error);
    throw error;
  }
};

export const solveMathProblem = async (
  imageBase64: string | null,
  mimeType: string | null,
  problemText: string,
  apiKey: string,
  modelId: string = "gemini-3-flash-preview"
): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey });

  const systemInstruction = `
    Bạn là giáo viên dạy Toán/Lý/Hóa giỏi. Nhiệm vụ của bạn là giải bài tập được cung cấp một cách chi tiết, dễ hiểu, từng bước một.
    Sử dụng LaTeX $...$ cho các công thức toán học.
    Trình bày đẹp, rõ ràng.
  `;

  const parts: any[] = [];
  if (problemText) parts.push({ text: `Đề bài: ${problemText}` });
  if (imageBase64 && mimeType) {
    parts.push({
      inlineData: {
        mimeType: mimeType,
        data: imageBase64,
      },
    });
  }
  parts.push({ text: "Hãy giải chi tiết bài tập trên." });

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: [{ role: "user", parts: parts }],
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.2,
      },
    });

    return response.text || "Không thể giải bài tập này.";
  } catch (error) {
    console.error("Solve Error:", error);
    throw error;
  }
};
