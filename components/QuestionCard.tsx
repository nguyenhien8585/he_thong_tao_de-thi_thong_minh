
import React, { useState } from 'react';
// Fix: Import Question and Difficulty from types.ts. MathQuestion was not exported.
import { Question, Difficulty } from '../types';
import MathRenderer from './MathRenderer';

interface QuestionCardProps {
  // Fix: Use Question type instead of the non-existent MathQuestion
  question: Question;
  index: number;
}

const QuestionCard: React.FC<QuestionCardProps> = ({ question, index }) => {
  const [showAnswer, setShowAnswer] = useState(false);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden transition-all hover:shadow-md mb-6">
      <div className="p-6">
        <div className="flex justify-between items-start mb-4">
          <span className="bg-indigo-50 text-indigo-700 text-xs font-bold px-2.5 py-1 rounded-full uppercase">
            Câu {index + 1}
          </span>
          <div className="flex gap-2">
            {/* Removed question.topic as it is not part of the Question interface in types.ts */}
            <span className={`text-xs px-2 py-1 rounded ${
              question.difficulty === Difficulty.NB ? 'bg-green-100 text-green-700' :
              question.difficulty === Difficulty.TH ? 'bg-blue-100 text-blue-700' :
              question.difficulty === Difficulty.VD ? 'bg-yellow-100 text-yellow-700' :
              'bg-red-100 text-red-700'
            }`}>
              {question.difficulty}
            </span>
          </div>
        </div>

        <div className="text-lg font-medium text-slate-800 mb-6">
          {/* Fix: Changed prop 'content' to 'text' to match MathRendererProps and accessed question.content */}
          <MathRenderer text={question.content} />
        </div>

        {question.options && question.options.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
            {question.options.map((option, i) => (
              <div 
                key={i} 
                className="flex items-center p-3 border border-slate-100 rounded-lg bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 transition-colors cursor-pointer group"
              >
                <span className="w-8 h-8 flex items-center justify-center rounded-full bg-white border border-slate-200 text-slate-500 font-bold text-sm mr-3 group-hover:border-indigo-300 group-hover:text-indigo-600">
                  {option.key}
                </span>
                {/* Fix: Changed prop 'content' to 'text' and passed option.text string instead of the object */}
                <MathRenderer text={option.text} className="text-slate-700 text-sm" />
              </div>
            ))}
          </div>
        )}

        <div className="pt-4 border-t border-slate-100 flex flex-col gap-4">
          <button
            onClick={() => setShowAnswer(!showAnswer)}
            className="text-indigo-600 text-sm font-semibold hover:text-indigo-800 flex items-center transition-colors self-start"
          >
            {showAnswer ? 'Ẩn đáp án' : 'Xem đáp án & lời giải'}
            <svg 
              className={`ml-1 w-4 h-4 transform transition-transform ${showAnswer ? 'rotate-180' : ''}`} 
              fill="none" 
              viewBox="0 0 24 24" 
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {showAnswer && (
            <div className="bg-indigo-50 rounded-lg p-4 animate-fadeIn">
              <div className="flex items-start mb-2">
                <span className="font-bold text-indigo-700 mr-2 shrink-0">Đáp án:</span>
                {/* Fix: Changed prop 'content' to 'text' */}
                <MathRenderer text={question.correctAnswer || ""} className="text-slate-800 font-medium" />
              </div>
              <div>
                <span className="font-bold text-indigo-700 block mb-1">Lời giải chi tiết:</span>
                {/* Fix: Changed prop 'content' to 'text' */}
                <MathRenderer text={question.explanation || ""} className="text-slate-700 text-sm leading-relaxed" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default QuestionCard;
