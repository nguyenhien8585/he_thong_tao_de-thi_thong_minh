
export enum Difficulty {
  NB = "Nhận biết",
  TH = "Thông hiểu",
  VD = "Vận dụng",
  VDC = "Vận dụng cao",
}

export enum QuestionType {
  MULTIPLE_CHOICE = "MCQ",
  TRUE_FALSE = "TF",
  SHORT_ANSWER = "SA"
}

export const QuestionTypeLabels: Record<string, string> = {
  [QuestionType.MULTIPLE_CHOICE]: "Trắc nghiệm ABCD",
  [QuestionType.TRUE_FALSE]: "Đúng/Sai (a, b, c, d)",
  [QuestionType.SHORT_ANSWER]: "Trả lời ngắn",
};

export interface TrueFalseStatement {
  id: string; // a, b, c, d
  text: string;
  isCorrect: boolean;
}

export interface Question {
  id: string;
  type: QuestionType;
  difficulty: Difficulty;
  content: string; 
  options?: { key: string; text: string }[];
  correctAnswer?: string;
  statements?: TrueFalseStatement[];
  explanation?: string;
  tikz?: string;
}

export interface AppState {
  topic: string;
  grade: string;
  subject: string;
  difficulty: Difficulty;
  questionType: QuestionType;
  quantity: number; // Tổng số câu hỏi
  includeExplanation: boolean;
}
