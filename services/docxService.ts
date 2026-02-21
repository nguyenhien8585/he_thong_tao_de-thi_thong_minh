
import { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle, Math as DocxMath, MathRun, MathSuperScript, MathSubScript, MathFraction, MathRadical } from "docx";
import FileSaver from "file-saver";
import { Question, QuestionType } from "../types";

// --- 1. Symbol Mapping ---
const latexSymbols: Record<string, string> = {
    "\\Delta": "Δ", "\\alpha": "α", "\\beta": "β", "\\gamma": "γ",
    "\\pi": "π", "\\infty": "∞", "\\theta": "θ", "\\lambda": "λ",
    "\\le": "≤", "\\ge": "≥", "\\ne": "≠",
    "\\approx": "≈", "\\pm": "±",
    "\\rightarrow": "→", "\\Rightarrow": "⇒", "\\Leftrightarrow": "⇔",
    "\\in": "∈", "\\subset": "⊂", "\\cup": "∪", "\\cap": "∩",
    "\\times": "×", "\\cdot": "·", "\\circ": "∘", "\\perp": "⊥",
    "\\angle": "∠", "\\degrees": "°"
};

// --- 2. Advanced Recursive Parser ---
const extractBracedContent = (text: string, startIndex: number): { content: string, newIndex: number } | null => {
    if (text[startIndex] !== '{') return null;
    let depth = 0;
    for (let i = startIndex; i < text.length; i++) {
        if (text[i] === '{') depth++;
        if (text[i] === '}') depth--;
        if (depth === 0) {
            return {
                content: text.substring(startIndex + 1, i),
                newIndex: i + 1
            };
        }
    }
    return null;
};

const parseLatexRecursive = (latex: string): any[] => {
    const nodes: any[] = [];
    let i = 0;
    let textBuffer = "";

    const flushBuffer = () => {
        if (textBuffer) {
            let processed = textBuffer;
            Object.entries(latexSymbols).forEach(([k, v]) => {
                processed = processed.split(k).join(v);
            });
            processed = processed.replace(/\\/g, ""); 
            nodes.push(new MathRun(processed));
            textBuffer = "";
        }
    };

    while (i < latex.length) {
        const char = latex[i];

        if (char === '\\') {
            flushBuffer();
            const remainder = latex.substring(i);
            
            if (remainder.startsWith("\\frac")) {
                const firstArg = extractBracedContent(latex, i + 5);
                if (firstArg) {
                    const secondArg = extractBracedContent(latex, firstArg.newIndex);
                    if (secondArg) {
                        nodes.push(new MathFraction({
                            numerator: parseLatexRecursive(firstArg.content),
                            denominator: parseLatexRecursive(secondArg.content)
                        }));
                        i = secondArg.newIndex;
                        continue;
                    }
                }
            }
            
            if (remainder.startsWith("\\sqrt")) {
                let degree: any[] = [];
                let contentStart = i + 5;
                if (latex[contentStart] === '[') {
                    const closeBracket = latex.indexOf(']', contentStart);
                    if (closeBracket > -1) {
                        degree = parseLatexRecursive(latex.substring(contentStart + 1, closeBracket));
                        contentStart = closeBracket + 1;
                    }
                }
                const arg = extractBracedContent(latex, contentStart);
                if (arg) {
                    nodes.push(new MathRadical({
                        degree: degree.length > 0 ? degree : undefined,
                        children: parseLatexRecursive(arg.content)
                    }));
                    i = arg.newIndex;
                    continue;
                }
            }

            if (remainder.startsWith("\\left")) { i += 5; continue; }
            if (remainder.startsWith("\\right")) { i += 6; continue; }
            if (remainder.startsWith("\\{")) { nodes.push(new MathRun("{")); i += 2; continue; }
            if (remainder.startsWith("\\}")) { nodes.push(new MathRun("}")); i += 2; continue; }

            textBuffer += char;
            i++;

        } else if (char === '^' || char === '_') {
            flushBuffer();
            const lastNode = nodes.pop();
            let scriptContent: any[] = [];
            let newIdx = i + 1;
            
            if (latex[newIdx] === '{') {
                const extracted = extractBracedContent(latex, newIdx);
                if (extracted) {
                    scriptContent = parseLatexRecursive(extracted.content);
                    newIdx = extracted.newIndex;
                }
            } else {
                scriptContent = [new MathRun(latex[newIdx])];
                newIdx++;
            }

            const base = lastNode ? [lastNode] : [new MathRun("")];
            if (char === '^') {
                nodes.push(new MathSuperScript({ children: base, superScript: scriptContent }));
            } else {
                nodes.push(new MathSubScript({ children: base, subScript: scriptContent }));
            }
            i = newIdx;

        } else if (char === '{' || char === '}') {
             i++;
        } else {
            textBuffer += char;
            i++;
        }
    }
    flushBuffer();
    return nodes;
};

const createParagraphChildren = (text: string): (TextRun | DocxMath)[] => {
  if (!text) return [];
  const parts = text.split(/(\$.*?\$)/g);
  return parts.flatMap((part) => {
    if (part.startsWith("$") && part.endsWith("$")) {
      const mathContent = part.slice(1, -1).trim();
      try {
          return [new DocxMath({ children: parseLatexRecursive(mathContent) })];
      } catch (e) {
          return [new TextRun({ text: part, color: "red" })];
      }
    }
    // Handle newlines by splitting into separate TextRuns with breaks
    const lineParts = part.split("\n");
    return lineParts.flatMap((line, idx) => {
        const tr = new TextRun({ text: line });
        return idx < lineParts.length - 1 ? [tr, new TextRun({ text: "", break: 1 })] : [tr];
    });
  });
};

export const exportToWord = async (questions: Question[], metadata: { topic: string; subject: string; grade: string }) => {
  const children = [];

  children.push(
    new Paragraph({
      text: `ĐỀ KIỂM TRA: ${metadata.topic.toUpperCase()}`,
      heading: HeadingLevel.HEADING_1,
      alignment: "center",
      spacing: { after: 300 },
    }),
    new Paragraph({
      text: `Môn: ${metadata.subject} - Lớp: ${metadata.grade}`,
      alignment: "center",
      spacing: { after: 500 },
    })
  );

  questions.forEach((q, index) => {
    children.push(
      new Paragraph({
        children: [
          new TextRun({ text: `Câu ${index + 1}: `, bold: true, color: "0F766E" }),
          ...createParagraphChildren(q.content),
        ],
        spacing: { before: 200, after: 100 },
      })
    );

    if (q.type === QuestionType.MULTIPLE_CHOICE && q.options) {
      q.options.forEach((opt) => {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${opt.key}. `, bold: true }),
              ...createParagraphChildren(opt.text),
            ],
            indent: { left: 720 },
          })
        );
      });
    } else if (q.type === QuestionType.TRUE_FALSE && q.statements) {
      const rows = [
        new TableRow({
          children: [
            new TableCell({ children: [new Paragraph({ text: "Mệnh đề", bold: true })] }),
            new TableCell({ children: [new Paragraph({ text: "Đúng / Sai", bold: true })] }),
          ],
        }),
      ];

      q.statements.forEach((stmt) => {
        rows.push(
          new TableRow({
            children: [
              new TableCell({ 
                children: [
                  new Paragraph({ 
                    children: [
                      new TextRun({ text: `${stmt.id}) `, bold: true }), 
                      ...createParagraphChildren(stmt.text)
                    ] 
                  })
                ] 
              }),
              new TableCell({ children: [new Paragraph("")] }),
            ],
          })
        );
      });

      children.push(
        new Table({
          rows: rows,
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
            bottom: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
            left: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
            right: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
            insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
            insideVertical: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
          }
        })
      );
    } else if (q.type === QuestionType.SHORT_ANSWER) {
      children.push(
        new Paragraph({
          text: "Trả lời: .................................................................................................",
          indent: { left: 720 },
          spacing: { after: 200 },
        })
      );
    }

    if (q.explanation) {
        children.push(
          new Paragraph({
            children: [
                new TextRun({ text: "Lời giải/Đáp án: ", bold: true, italics: true, color: "666666" }),
                new TextRun({ text: "", break: 1 }), // Xuống dòng ngay sau nhãn
                ...createParagraphChildren(q.type === QuestionType.MULTIPLE_CHOICE ? `Đáp án ${q.correctAnswer}. ${q.explanation}` : q.explanation)
            ],
            spacing: { before: 100, after: 300 },
          })
        );
    }
  });

  const doc = new Document({
    sections: [{ properties: {}, children: children }],
  });

  const blob = await Packer.toBlob(doc);
  const saveAs = (FileSaver as any).saveAs || FileSaver;
  saveAs(blob, `De_Thi_${metadata.subject}_${metadata.topic.replace(/\s+/g, "_")}.docx`);
};
