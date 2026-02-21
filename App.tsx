
import React, { useState, useEffect } from "react";
import { BookOpen, Download, Layers, Loader2, Sparkles, Wand2, ChevronDown, ChevronUp, AlertCircle, CheckCircle2, HelpCircle, FileText, Hash, Copy, Settings, Key, ExternalLink, X, RotateCcw, CheckCircle, Image as ImageIcon, UploadCloud, Trash2, Calculator, Code2 } from "lucide-react";
import { Difficulty, QuestionType, QuestionTypeLabels, AppState, Question } from "./types";
import { generateQuestions, generateSimilarQuestions, generateTikZCode, solveMathProblem } from "./services/geminiService";
import { exportToWord } from "./services/docxService";
import MathRenderer from "./components/MathRenderer";

const SUBJECTS_WITH_SA = ["Toán", "Vật Lý", "Hóa Học", "Sinh Học", "Địa Lý"];
const SUBJECTS_WITHOUT_SA = ["Lịch Sử", "GDKTPL", "Tin Học", "Công nghệ Nông nghiệp", "Công nghệ Công nghiệp"];
const ALL_SUBJECTS = [...SUBJECTS_WITH_SA, ...SUBJECTS_WITHOUT_SA];

const AI_MODELS = [
  { id: "gemini-3-flash-preview", name: "Gemini 3 Flash Preview", desc: "Tốc độ cao, mặc định" },
  { id: "gemini-3-pro-preview", name: "Gemini 3 Pro Preview", desc: "Cân bằng tốt" },
  { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash", desc: "Ổn định, nhanh" }
];

function App() {
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [activeTab, setActiveTab] = useState<'create' | 'similar' | 'solve'>('create');

  // ── Tab 1: Tạo đề ─────────────────────────────────────────────────────────
  const [createQuestions, setCreateQuestions] = useState<Question[]>([]);
  const [createExpandedExplanations, setCreateExpandedExplanations] = useState<Record<string, boolean>>({});
  const [createConfig, setCreateConfig] = useState<AppState>({
    topic: "",
    grade: "12",
    subject: "Toán",
    difficulty: Difficulty.TH,
    questionType: QuestionType.MULTIPLE_CHOICE,
    quantity: 5,
    includeExplanation: true,
  });

  // ── Tab 2: Tạo bài tương tự ───────────────────────────────────────────────
  const [similarQuestions, setSimilarQuestions] = useState<Question[]>([]);
  const [similarExpandedExplanations, setSimilarExpandedExplanations] = useState<Record<string, boolean>>({});
  const [similarImage, setSimilarImage] = useState<string | null>(null);
  const [similarProblemText, setSimilarProblemText] = useState("");
  const [similarTikZCode, setSimilarTikZCode] = useState<string | null>(null);
  const [includeTikZ, setIncludeTikZ] = useState(false);
  const [similarConfig, setSimilarConfig] = useState<AppState>({
    topic: "",
    grade: "12",
    subject: "Toán",
    difficulty: Difficulty.TH,
    questionType: QuestionType.MULTIPLE_CHOICE,
    quantity: 5,
    includeExplanation: true,
  });

  // ── Tab 3: Giải toán ──────────────────────────────────────────────────────
  const [solveImage, setSolveImage] = useState<string | null>(null);
  const [solveProblemText, setSolveProblemText] = useState("");
  const [solveMathSolution, setSolveMathSolution] = useState<string | null>(null);

  // ── API Key & Model ───────────────────────────────────────────────────────
  const [apiKeys, setApiKeys] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("GEMINI_API_KEYS");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [selectedModel, setSelectedModel] = useState<string>(localStorage.getItem("GEMINI_SELECTED_MODEL") || "gemini-3-flash-preview");
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [tempApiKeysText, setTempApiKeysText] = useState("");

  // ── Derived helpers ───────────────────────────────────────────────────────
  const config = activeTab === 'create' ? createConfig : similarConfig;
  const setConfig = activeTab === 'create' ? setCreateConfig : setSimilarConfig;

  // Per-tab image & text helpers
  const selectedImage = activeTab === 'similar' ? similarImage : solveImage;
  const problemText = activeTab === 'similar' ? similarProblemText : solveProblemText;
  const setProblemText = activeTab === 'similar'
    ? (v: string) => setSimilarProblemText(v)
    : (v: string) => setSolveProblemText(v);

  const loadingMessages = [
    "Đang phân tích cấu trúc môn học...",
    "Đang soạn thảo tư liệu nguồn...",
    "Kiểm tra giới hạn 4 ký tự đáp án...",
    "Thiết kế lời giải chi tiết a,b,c,d...",
    "Đang hoàn tất định dạng văn bản..."
  ];

  useEffect(() => {
    if (apiKeys.length === 0) {
      setShowApiKeyModal(true);
    }
  }, []);

  useEffect(() => {
    let interval: any;
    if (loading) {
      interval = setInterval(() => {
        setLoadingStep((prev) => (prev + 1) % loadingMessages.length);
      }, 1500);
    } else {
      setLoadingStep(0);
    }
    return () => clearInterval(interval);
  }, [loading]);

  useEffect(() => {
    const available = getAvailableQuestionTypes(config.subject);
    if (!available.includes(config.questionType)) {
      setConfig(prev => ({ ...prev, questionType: available[0] }));
    }
  }, [config.subject]);

  const getAvailableQuestionTypes = (subject: string) => {
    if (SUBJECTS_WITHOUT_SA.includes(subject)) {
      return [QuestionType.MULTIPLE_CHOICE, QuestionType.TRUE_FALSE];
    }
    return [QuestionType.MULTIPLE_CHOICE, QuestionType.TRUE_FALSE, QuestionType.SHORT_ANSWER];
  };

  const handleInputChange = (field: keyof AppState, value: any) => {
    setConfig((prev) => ({ ...prev, [field]: value }));
  };

  const toggleExplanation = (id: string) => {
    if (activeTab === 'create') {
      setCreateExpandedExplanations((prev) => ({ ...prev, [id]: !prev[id] }));
    } else {
      setSimilarExpandedExplanations((prev) => ({ ...prev, [id]: !prev[id] }));
    }
  };

  const saveConfig = () => {
    const keys = tempApiKeysText.split("\n").map(k => k.trim()).filter(k => k !== "");
    if (keys.length > 0) {
      localStorage.setItem("GEMINI_API_KEYS", JSON.stringify(keys));
      localStorage.setItem("GEMINI_SELECTED_MODEL", selectedModel);
      setApiKeys(keys);
      setShowApiKeyModal(false);
    } else {
      alert("Vui lòng nhập ít nhất một API Key hợp lệ.");
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (activeTab === 'similar') {
          setSimilarImage(reader.result as string);
        } else {
          setSolveImage(reader.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const removeImage = () => {
    if (activeTab === 'similar') {
      setSimilarImage(null);
    } else {
      setSolveImage(null);
    }
  };

  const handleGenerateTikZ = async () => {
    if (!similarImage) return;
    if (apiKeys.length === 0) {
      setShowApiKeyModal(true);
      return;
    }
    setLoading(true);
    const randomKey = apiKeys[Math.floor(Math.random() * apiKeys.length)];
    try {
      const parts = similarImage.split(',');
      const mimeType = parts[0].match(/:(.*?);/)?.[1] || 'image/png';
      const base64Data = parts[1];
      const code = await generateTikZCode(base64Data, mimeType, randomKey, selectedModel);
      setSimilarTikZCode(code);
    } catch (error) {
      console.error(error);
      alert("Lỗi khi tạo mã TikZ.");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = async () => {
    if (apiKeys.length === 0) {
      setShowApiKeyModal(true);
      return;
    }

    if (activeTab === 'create' && !createConfig.topic.trim()) {
      alert("Vui lòng nhập chủ đề!");
      return;
    }

    if (activeTab === 'similar' && !similarImage && !similarProblemText.trim()) {
      alert("Vui lòng tải lên ảnh hoặc nhập nội dung bài toán!");
      return;
    }

    if (activeTab === 'solve' && !solveImage && !solveProblemText.trim()) {
      alert("Vui lòng tải lên ảnh hoặc nhập nội dung bài toán!");
      return;
    }

    setLoading(true);

    // Reset only the current tab's results
    if (activeTab === 'create') {
      setCreateQuestions([]);
      setCreateExpandedExplanations({});
    } else if (activeTab === 'similar') {
      setSimilarQuestions([]);
      setSimilarExpandedExplanations({});
      setSimilarTikZCode(null);
    } else {
      setSolveMathSolution(null);
    }

    const randomKey = apiKeys[Math.floor(Math.random() * apiKeys.length)];

    try {
      if (activeTab === 'create') {
        const questions = await generateQuestions(createConfig, randomKey, selectedModel);
        setCreateQuestions(questions);
      } else if (activeTab === 'similar') {
        let base64Data = null;
        let mimeType = null;
        if (similarImage) {
          const parts = similarImage.split(',');
          mimeType = parts[0].match(/:(.*?);/)?.[1] || 'image/png';
          base64Data = parts[1];
        }
        const questions = await generateSimilarQuestions(base64Data, mimeType, similarProblemText, similarConfig, includeTikZ, randomKey, selectedModel);
        setSimilarQuestions(questions);
      } else if (activeTab === 'solve') {
        let base64Data = null;
        let mimeType = null;
        if (solveImage) {
          const parts = solveImage.split(',');
          mimeType = parts[0].match(/:(.*?);/)?.[1] || 'image/png';
          base64Data = parts[1];
        }
        const solution = await solveMathProblem(base64Data, mimeType, solveProblemText, randomKey, selectedModel);
        setSolveMathSolution(solution);
      }
    } catch (error: any) {
      console.error(error);
      const msg = error.message?.toLowerCase() || "";
      if (msg.includes("api_key_invalid") || msg.includes("403") || msg.includes("401")) {
        alert("Một hoặc nhiều API Key không hợp lệ. Vui lòng kiểm tra lại cấu hình.");
        setShowApiKeyModal(true);
      } else {
        alert("Hệ thống AI đang bận hoặc có lỗi xảy ra. Vui lòng thử lại sau.");
      }
    } finally {
      setLoading(false);
    }
  };

  // ── Derived display values for the active tab ─────────────────────────────
  const activeQuestions = activeTab === 'create'
    ? createQuestions
    : activeTab === 'similar'
      ? similarQuestions
      : [];

  const activeExpandedExplanations = activeTab === 'create'
    ? createExpandedExplanations
    : similarExpandedExplanations;

  const activeConfig = activeTab === 'create' ? createConfig : similarConfig;

  const activeTikZCode = activeTab === 'similar' ? similarTikZCode : null;
  const activeMathSolution = activeTab === 'solve' ? solveMathSolution : null;

  const hasActiveResult =
    activeQuestions.length > 0 || activeMathSolution !== null || activeTikZCode !== null;

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 font-sans antialiased">
      {/* API Key Modal */}
      {showApiKeyModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-[1.5rem] shadow-2xl w-full max-w-md my-auto border border-slate-100 animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 flex items-center justify-between border-b border-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="text-blue-600">
                   <Settings className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-slate-800 tracking-tight">Cài đặt API Key</h3>
              </div>
              <button
                onClick={() => {
                  setTempApiKeysText("");
                  setSelectedModel("gemini-3-flash-preview");
                }}
                className="p-1.5 hover:bg-slate-100 rounded-full transition-colors text-slate-400"
              >
                <RotateCcw className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="text-slate-500 text-[14px] leading-relaxed">
                Để sử dụng <span className="font-bold text-slate-800">MathGenius AI</span>, bạn cần cung cấp Gemini API Key của riêng mình (Google AI Studio). Nhập mỗi key trên một dòng.
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-400 uppercase tracking-[0.1em] mb-2.5">GEMINI API KEY</label>
                <textarea
                  placeholder="Dán các API Key của bạn tại đây... (Mỗi dòng 1 key)"
                  className="w-full px-5 py-4 bg-white border border-blue-200 rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none font-mono text-sm shadow-sm min-h-[110px] max-h-[150px] transition-all resize-none"
                  value={tempApiKeysText}
                  onChange={(e) => setTempApiKeysText(e.target.value)}
                />
                <a
                  href="https://aistudio.google.com/api-keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 mt-3 hover:underline"
                >
                  Google AI Studio <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-400 uppercase tracking-[0.1em] mb-4">CHỌN MODEL AI</label>
                <div className="space-y-3 max-h-[220px] overflow-y-auto pr-1 custom-scrollbar">
                  {AI_MODELS.map((model) => (
                    <div
                      key={model.id}
                      onClick={() => setSelectedModel(model.id)}
                      className={`flex items-center justify-between p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                        selectedModel === model.id
                        ? 'border-blue-600 bg-white'
                        : 'border-slate-100 bg-white hover:border-slate-200'
                      }`}
                    >
                      <div>
                        <div className={`font-bold text-sm ${selectedModel === model.id ? 'text-blue-600' : 'text-slate-800'}`}>{model.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 font-medium">{model.desc}</div>
                      </div>
                      {selectedModel === model.id && (
                        <div className="text-blue-600">
                           <CheckCircle className="w-6 h-6 fill-blue-50" />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2">
                <button
                  onClick={saveConfig}
                  className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-xl shadow-lg shadow-blue-100 transition-all active:scale-95 text-sm uppercase tracking-wider"
                >
                  Lưu & Bắt đầu
                </button>
                <p className="text-[11px] text-center text-slate-400 mt-5 font-medium">
                   Key được lưu cục bộ trên trình duyệt của bạn <br/> (LocalStorage).
                </p>
              </div>
            </div>

            {apiKeys.length > 0 && (
              <button
                onClick={() => setShowApiKeyModal(false)}
                className="absolute top-4 right-4 text-slate-300 hover:text-slate-500 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      )}

      <header className="bg-white/80 backdrop-blur-md border-b border-slate-200 sticky top-0 z-50">
        <div className="container mx-auto px-4 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-2.5 rounded-2xl shadow-blue-200 shadow-lg">
                <BookOpen className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tighter text-slate-800 uppercase leading-none">EduGen <span className="text-blue-600">PRO</span></h1>
              <span className="text-[9px] font-bold text-slate-400 tracking-widest uppercase">AI Question Generator</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setTempApiKeysText(apiKeys.join("\n"));
                setShowApiKeyModal(true);
              }}
              className="group flex flex-col items-end"
            >
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-4 py-2 rounded-xl group-hover:bg-blue-50 group-hover:border-blue-200 transition-all">
                <Settings className="w-4 h-4 text-slate-500 group-hover:text-blue-600 group-hover:rotate-45 transition-transform" />
                <span className="text-xs font-black text-slate-600 group-hover:text-blue-700 uppercase tracking-tight">API Key Settings</span>
              </div>
              <span className="text-[9px] font-black text-rose-500 uppercase tracking-tight mt-1 animate-pulse">
                Lấy API key để sử dụng app
              </span>
            </button>

            {/* Nút xuất Word riêng cho từng tab */}
            {activeTab === 'create' && createQuestions.length > 0 && (
              <button
                onClick={() => exportToWord(createQuestions, createConfig)}
                className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-black hover:bg-blue-700 transition-all shadow-md active:scale-95"
              >
                <Download className="w-4 h-4" />
                XUẤT WORD
              </button>
            )}
            {activeTab === 'similar' && similarQuestions.length > 0 && (
              <button
                onClick={() => exportToWord(similarQuestions, similarConfig)}
                className="flex items-center gap-2 bg-indigo-600 text-white px-5 py-2.5 rounded-xl text-sm font-black hover:bg-indigo-700 transition-all shadow-md active:scale-95"
              >
                <Download className="w-4 h-4" />
                XUẤT WORD
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4">
          <div className="bg-white rounded-[2.5rem] shadow-sm border border-slate-200 p-8 sticky top-24">

            {/* Tabs */}
            <div className="flex p-1 bg-slate-100 rounded-xl mb-6">
              <button
                onClick={() => setActiveTab('create')}
                className={`flex-1 py-2.5 text-xs font-black uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-2 ${
                  activeTab === 'create'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <Layers className="w-4 h-4" />
                Tạo đề
              </button>
              <button
                onClick={() => setActiveTab('similar')}
                className={`flex-1 py-2.5 text-xs font-black uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-2 ${
                  activeTab === 'similar'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <ImageIcon className="w-4 h-4" />
                Tạo bài tương tự
              </button>
              <button
                onClick={() => setActiveTab('solve')}
                className={`flex-1 py-2.5 text-xs font-black uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-2 ${
                  activeTab === 'solve'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <Calculator className="w-4 h-4" />
                Giải toán
              </button>
            </div>

            <h2 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em] flex items-center gap-2 mb-8 border-b border-slate-50 pb-4">
              {activeTab === 'create' ? 'Cấu hình đề thi' : (activeTab === 'similar' ? 'Cấu hình bài tương tự' : 'Giải bài tập')}
            </h2>

            <div className="space-y-6">

              {(activeTab === 'similar' || activeTab === 'solve') && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase ml-1 tracking-wider">Ảnh đề bài (Tùy chọn)</label>
                    {!selectedImage ? (
                      <div className="border-2 border-dashed border-slate-200 rounded-2xl p-6 flex flex-col items-center justify-center text-center hover:border-blue-300 hover:bg-blue-50/50 transition-all cursor-pointer relative group">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageUpload}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                        <div className="bg-blue-50 p-3 rounded-full mb-3 group-hover:scale-110 transition-transform">
                          <UploadCloud className="w-6 h-6 text-blue-500" />
                        </div>
                        <p className="text-xs font-bold text-slate-600">Tải ảnh lên</p>
                        <p className="text-[10px] text-slate-400 mt-1">PNG, JPG (Max 5MB)</p>
                      </div>
                    ) : (
                      <div className="relative rounded-2xl overflow-hidden border border-slate-200 group">
                        <img src={selectedImage} alt="Preview" className="w-full h-auto object-cover max-h-48" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                          <button
                            onClick={removeImage}
                            className="bg-white/20 backdrop-blur-md p-2 rounded-full text-white hover:bg-red-500 hover:text-white transition-all"
                            title="Xóa ảnh"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase ml-1 tracking-wider">Nội dung bài toán (Hoặc gõ trực tiếp)</label>
                    <textarea
                      className="w-full rounded-2xl border-slate-200 border bg-slate-50 px-4 py-3.5 text-sm font-bold focus:ring-2 focus:ring-blue-500 outline-none placeholder:text-slate-300 transition-all resize-none min-h-[100px]"
                      placeholder="Nhập nội dung bài toán tại đây..."
                      value={problemText}
                      onChange={(e) => setProblemText(e.target.value)}
                    />
                  </div>

                  {activeTab === 'similar' && (
                    <div className="flex items-center justify-between p-4 bg-indigo-50/50 rounded-2xl border border-indigo-100 mt-4">
                        <span className="text-xs font-black text-indigo-700 tracking-tight flex items-center gap-2">
                            <Code2 className="w-4 h-4" /> Tạo mã TikZ (Nếu có ảnh)
                        </span>
                        <div
                        className={`w-12 h-6 rounded-full p-1 cursor-pointer transition-colors duration-300 ${includeTikZ ? 'bg-indigo-600' : 'bg-slate-200'}`}
                        onClick={() => setIncludeTikZ(!includeTikZ)}
                        >
                        <div className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform duration-300 ${includeTikZ ? 'translate-x-6' : 'translate-x-0'}`} />
                        </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab !== 'solve' && (
                <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase ml-1 tracking-wider">Môn học</label>
                  <div className="relative">
                    <select
                      className="w-full rounded-2xl border-slate-200 border bg-slate-50 px-4 py-3.5 text-sm font-bold focus:ring-2 focus:ring-blue-500 outline-none appearance-none"
                      value={config.subject}
                      onChange={(e) => handleInputChange("subject", e.target.value)}
                    >
                      {ALL_SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase ml-1 tracking-wider">Lớp học</label>
                  <div className="relative">
                    <select
                      className="w-full rounded-2xl border-slate-200 border bg-slate-50 px-4 py-3.5 text-sm font-bold focus:ring-2 focus:ring-blue-500 outline-none appearance-none"
                      value={config.grade}
                      onChange={(e) => handleInputChange("grade", e.target.value)}
                    >
                       {[10, 11, 12].map((g) => (
                        <option key={g} value={g.toString()}>{`Khối ${g}`}</option>
                       ))}
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  </div>
                </div>
              </div>
              )}

              {activeTab === 'create' && (
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase ml-1 tracking-wider">Chủ đề bài học</label>
                  <div className="relative group">
                    <FileText className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 group-focus-within:text-blue-500 transition-colors" />
                    <input
                      type="text"
                      className="w-full rounded-2xl border-slate-200 border bg-slate-50 pl-11 pr-4 py-3.5 text-sm font-bold focus:ring-2 focus:ring-blue-500 outline-none placeholder:text-slate-300 transition-all"
                      placeholder="VD: Đạo hàm, Cách mạng Pháp, Biến đổi khí hậu..."
                      value={createConfig.topic}
                      onChange={(e) => handleInputChange("topic", e.target.value)}
                    />
                  </div>
                </div>
              )}

              {activeTab !== 'solve' && (
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 uppercase ml-1 tracking-wider">Dạng câu hỏi</label>
                <div className="relative">
                  <select
                    className="w-full rounded-2xl border-slate-200 border bg-slate-50 px-4 py-3.5 text-sm font-bold focus:ring-2 focus:ring-blue-500 outline-none appearance-none"
                    value={config.questionType}
                    onChange={(e) => handleInputChange("questionType", e.target.value as QuestionType)}
                  >
                    {getAvailableQuestionTypes(config.subject).map(type => (
                      <option key={type} value={type}>{QuestionTypeLabels[type]}</option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                </div>
              </div>
              )}

              {activeTab !== 'solve' && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase ml-1 tracking-wider flex items-center gap-1">
                    <Hash className="w-3 h-3" /> Số lượng
                  </label>
                  <input
                    type="number"
                    min="1" max="20"
                    className="w-full rounded-2xl border-slate-200 border bg-slate-50 px-4 py-3.5 text-sm font-bold focus:ring-2 focus:ring-blue-500"
                    value={config.quantity}
                    onChange={(e) => handleInputChange("quantity", parseInt(e.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase ml-1 tracking-wider">Cấp độ</label>
                  <div className="relative">
                    <select
                      className="w-full rounded-2xl border-slate-200 border bg-slate-50 px-4 py-3.5 text-sm font-bold focus:ring-2 focus:ring-blue-500 outline-none appearance-none"
                      value={config.difficulty}
                      onChange={(e) => handleInputChange("difficulty", e.target.value as Difficulty)}
                    >
                      {Object.values(Difficulty).map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  </div>
                </div>
              </div>
              )}

              {activeTab !== 'solve' && (
              <div className="flex items-center justify-between p-4 bg-blue-50/50 rounded-2xl border border-blue-100">
                <span className="text-xs font-black text-blue-700 tracking-tight">Kèm lời giải chi tiết</span>
                <div
                  className={`w-12 h-6 rounded-full p-1 cursor-pointer transition-colors duration-300 ${config.includeExplanation ? 'bg-blue-600' : 'bg-slate-200'}`}
                  onClick={() => handleInputChange("includeExplanation", !config.includeExplanation)}
                >
                  <div className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform duration-300 ${config.includeExplanation ? 'translate-x-6' : 'translate-x-0'}`} />
                </div>
              </div>
              )}

              <button
                onClick={handleGenerate}
                disabled={loading}
                className={`w-full py-5 px-6 rounded-[1.5rem] text-white font-black text-sm shadow-xl shadow-blue-100 transition-all flex items-center justify-center gap-3 mt-4 ${
                  loading ? "bg-slate-400" : "bg-blue-600 hover:bg-blue-700 active:scale-95"
                }`}
              >
                {loading ? <Loader2 className="animate-spin w-5 h-5" /> : <Wand2 className="w-5 h-5" />}
                {loading ? "AI ĐANG LÀM VIỆC..." : (activeTab === 'create' ? "BẮT ĐẦU SOẠN ĐỀ" : (activeTab === 'similar' ? "TẠO BÀI TƯƠNG TỰ" : "GIẢI BÀI TẬP"))}
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-[600px] bg-white rounded-[3rem] border border-slate-100 shadow-xl overflow-hidden relative">
                <div className="absolute inset-0 bg-blue-50/20 animate-pulse"></div>
                <div className="relative z-10 flex flex-col items-center">
                  <div className="w-24 h-24 border-8 border-blue-100 border-t-blue-600 rounded-full animate-spin mb-8"></div>
                  <p className="text-2xl font-black text-slate-800 tracking-tight px-12 text-center max-w-lg leading-snug">
                      {loadingMessages[loadingStep]}
                  </p>
                  <span className="mt-4 text-xs font-bold text-slate-400 uppercase tracking-[0.3em]">Processing with {AI_MODELS.find(m => m.id === selectedModel)?.name}</span>
                </div>
            </div>
          ) : !hasActiveResult ? (
            <div className="h-[600px] flex flex-col items-center justify-center border-4 border-dashed border-slate-200 rounded-[3rem] bg-white/50 group hover:border-blue-200 transition-all">
              <div className="bg-white p-6 rounded-full shadow-xl mb-6 group-hover:scale-110 transition-transform duration-500">
                <Sparkles className="w-16 h-16 text-indigo-400" />
              </div>
              <p className="text-base font-black text-slate-400 uppercase tracking-[0.2em] text-center px-8">
                {activeTab === 'create' ? "AI đã sẵn sàng soạn thảo đề thi cho bạn" : (activeTab === 'similar' ? "Tải ảnh hoặc nhập đề để AI tạo bài tương tự" : "Tải ảnh hoặc nhập đề để AI giải chi tiết")}
              </p>
            </div>
          ) : (
            <div className="space-y-8 pb-20">
              {activeTikZCode && (
                <div className="bg-white rounded-[2.5rem] shadow-sm border border-slate-200 overflow-hidden p-8 mb-8">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-black text-slate-800 flex items-center gap-2">
                       <Code2 className="w-5 h-5 text-blue-600" /> Mã TikZ
                    </h3>
                    <button
                      onClick={() => {navigator.clipboard.writeText(activeTikZCode); alert("Đã sao chép!");}}
                      className="p-2 hover:bg-slate-100 rounded-full text-slate-500"
                    >
                      <Copy className="w-5 h-5" />
                    </button>
                  </div>
                  <pre className="bg-slate-900 text-slate-50 p-6 rounded-2xl overflow-x-auto text-xs font-mono">
                    {activeTikZCode}
                  </pre>
                </div>
              )}

              {activeMathSolution && (
                <div className="bg-white rounded-[2.5rem] shadow-sm border border-slate-200 overflow-hidden p-10 animate-in fade-in slide-in-from-bottom-8 duration-700">
                   <div className="flex items-center gap-3 mb-8 border-b border-slate-100 pb-6">
                      <div className="bg-green-100 p-3 rounded-2xl">
                         <CheckCircle2 className="w-6 h-6 text-green-600" />
                      </div>
                      <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">Lời giải chi tiết</h3>
                   </div>
                   <div className="text-lg text-slate-800 leading-relaxed font-medium whitespace-pre-wrap">
                      <MathRenderer text={activeMathSolution} />
                   </div>
                </div>
              )}

              {activeQuestions.map((q, idx) => (
                <div key={q.id} className="bg-white rounded-[2.5rem] shadow-sm border border-slate-200 overflow-hidden animate-in fade-in slide-in-from-bottom-8 duration-700">
                  <div className="bg-slate-50/80 px-10 py-5 flex justify-between items-center border-b border-slate-100">
                    <div className="flex items-center gap-4">
                      <div className="bg-slate-900 text-white w-10 h-10 rounded-2xl flex items-center justify-center font-black text-sm shadow-lg shadow-slate-200">
                        {idx + 1}
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[10px] font-black uppercase text-blue-600 tracking-widest leading-none mb-1">Cấp độ {q.difficulty}</span>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Môn {activeConfig.subject}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-10">
                    <div className="text-xl text-slate-800 mb-10 font-bold leading-relaxed whitespace-pre-wrap bg-blue-50/30 p-8 rounded-3xl border-l-8 border-blue-500 shadow-inner">
                      <MathRenderer text={q.content} />
                    </div>

                    {q.tikz && (
                      <div className="mb-10 bg-white border border-slate-200 rounded-3xl p-6 overflow-hidden">
                        <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-2">
                           <span className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                              <Code2 className="w-4 h-4" /> Mã TikZ hình vẽ
                           </span>
                           <button
                              onClick={() => {navigator.clipboard.writeText(q.tikz || ""); alert("Đã sao chép!");}}
                              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-blue-600 transition-colors"
                              title="Sao chép mã TikZ"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                        </div>
                        <pre className="text-[10px] font-mono text-slate-600 overflow-x-auto whitespace-pre-wrap bg-slate-50 p-4 rounded-xl border border-slate-100">
                          {q.tikz}
                        </pre>
                      </div>
                    )}

                    {q.options && q.options.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
                        {q.options.map((opt) => (
                          <div key={opt.key} className="flex items-start gap-4 p-5 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-white hover:border-blue-200 hover:shadow-lg transition-all group cursor-default">
                            <span className="font-black text-blue-600 bg-white w-8 h-8 rounded-lg flex items-center justify-center shadow-sm border border-blue-50 group-hover:bg-blue-600 group-hover:text-white transition-colors">{opt.key}</span>
                            <MathRenderer text={opt.text} className="font-bold text-slate-700 mt-1" />
                          </div>
                        ))}
                      </div>
                    )}

                    {q.statements && (
                      <div className="space-y-4 mb-8">
                        <div className="flex items-center gap-2 mb-4">
                            <AlertCircle className="w-5 h-5 text-blue-500" />
                            <span className="text-[11px] font-black uppercase tracking-widest text-slate-400">Dạng câu hỏi Đúng/Sai (Cấu trúc 2025):</span>
                        </div>
                        {q.statements.map((stmt) => (
                          <div key={stmt.id} className="flex items-center justify-between p-6 rounded-3xl border border-slate-100 bg-white shadow-sm hover:border-blue-100 transition-all group">
                            <div className="flex items-start gap-5 pr-4">
                              <span className="font-black text-slate-300 w-10 lowercase shrink-0 text-xl leading-none mt-1 group-hover:text-blue-400 transition-colors">
                                {stmt.id})
                              </span>
                              <MathRenderer text={stmt.text} className="text-slate-800 font-bold text-base leading-relaxed" />
                            </div>
                            <div className={`shrink-0 px-5 py-2 rounded-xl text-[11px] font-black tracking-[0.2em] uppercase shadow-sm ${
                              stmt.isCorrect
                                ? 'bg-green-50 text-green-600 border border-green-100'
                                : 'bg-rose-50 text-rose-600 border border-rose-100'
                            }`}>
                              {stmt.isCorrect ? "ĐÚNG" : "SAI"}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {q.type === QuestionType.SHORT_ANSWER && (
                      <div className="bg-blue-50/30 border-2 border-dashed border-blue-200 rounded-3xl p-8 text-center mb-8 relative overflow-hidden group">
                        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                            <Key className="w-20 h-20 -rotate-12" />
                        </div>
                        <div className="text-[11px] font-black uppercase tracking-[0.3em] text-blue-600 mb-4 flex items-center justify-center gap-2">
                           <Hash className="w-4 h-4" /> Đáp án ngắn (Tối đa 4 ký tự)
                        </div>
                        <div className="w-64 h-16 bg-white border-4 border-blue-100 rounded-2xl mx-auto shadow-inner flex items-center justify-center text-slate-200 font-black tracking-widest">
                           _ _ _ _
                        </div>
                        <p className="mt-4 text-[10px] text-slate-400 font-bold uppercase tracking-tighter">Làm tròn đến hàng phần mười nếu là số thập phân</p>
                      </div>
                    )}

                    {activeConfig.includeExplanation && q.explanation && (
                      <div className="mt-10 pt-8 border-t border-slate-100">
                        <button
                          onClick={() => toggleExplanation(q.id)}
                          className={`flex items-center gap-2 text-[11px] font-black px-6 py-3 rounded-full active:scale-95 transition-all shadow-sm ${
                            activeExpandedExplanations[q.id]
                            ? 'bg-slate-900 text-white'
                            : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                          }`}
                        >
                          {activeExpandedExplanations[q.id] ? <ChevronUp className="w-4 h-4" /> : <HelpCircle className="w-4 h-4" />}
                          {activeExpandedExplanations[q.id] ? "ẨN LỜI GIẢI CHI TIẾT" : "XEM LỜI GIẢI CHI TIẾT"}
                        </button>

                        {activeExpandedExplanations[q.id] && (
                          <div className="mt-6 p-8 bg-slate-50/80 rounded-[2rem] border border-slate-100 animate-in zoom-in-95 duration-300">
                             <div className="mb-6 flex items-center gap-3 text-blue-600">
                                <CheckCircle2 className="w-5 h-5" />
                                <span className="text-[12px] font-black uppercase tracking-widest">HƯỚNG DẪN VÀ ĐÁP ÁN</span>
                             </div>
                             <div className="space-y-6">
                                {q.correctAnswer && (
                                  <div className="inline-flex items-center gap-2 px-6 py-3 bg-white rounded-2xl border border-blue-100 shadow-sm">
                                    <span className="text-[10px] font-black text-slate-400 uppercase">Đáp án:</span>
                                    <span className="font-black text-blue-600 text-lg">{q.correctAnswer}</span>
                                  </div>
                                )}
                                <div className="text-base text-slate-700 leading-relaxed font-bold whitespace-pre-line border-l-4 border-blue-200 pl-6 py-2 bg-white/50 rounded-r-2xl">
                                    <MathRenderer text={q.explanation} />
                                </div>
                             </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
