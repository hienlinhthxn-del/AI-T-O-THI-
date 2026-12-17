import {
  BookOpen,
  ClipboardList,
  FilePlus2,
  FileUp,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  Lock,
  Menu,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { DashboardView } from './components/DashboardView';
import { ExamDetailWorkspace } from './components/ExamDetailWorkspace';
import { GenerateExamView } from './components/GenerateExamView';
import { LibraryView } from './components/LibraryView';
import { RecreatePdfView } from './components/RecreatePdfView';
import { ResultsGradingView } from './components/ResultsGradingView';
import { StorageGuideModal } from './components/StorageGuideModal';
import { StudentPracticeView } from './components/StudentPracticeView';
import type {
  DashboardSummary,
  ExamDocument,
  PracticeLink,
  PracticeSubmission,
  UploadedPdfRecord,
} from './types';
import { api, setTeacherToken } from './utils/api';

type NavTab = 'dashboard' | 'recreate' | 'generate' | 'library' | 'results';

function parsePracticeRoute(pathname: string): string | null {
  const match = pathname.match(/^\/luyen-tap\/([A-Za-z0-9_-]+)\/?$/);
  return match ? match[1] : null;
}

const EMPTY_SUMMARY: DashboardSummary = {
  totalExams: 0,
  recreatedExams: 0,
  generatedExams: 0,
  totalUploadedPdfs: 0,
  activePracticeLinks: 0,
  totalSubmissions: 0,
};

export default function App() {
  // Check if URL is directly a public parent practice link (/luyen-tap/:shareId)
  const [publicShareId, setPublicShareId] = useState<string | null>(() =>
    parsePracticeRoute(window.location.pathname)
  );
  const [previewShareId, setPreviewShareId] = useState<string | null>(null);

  // Teacher Auth Gate (only prompts passcode if TEACHER_ACCESS_CODE is set in env)
  const [authReady, setAuthReady] = useState(false);
  const [passcodeRequired, setPasscodeRequired] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  // Navigation & workspace state
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);
  const [generateSourceId, setGenerateSourceId] = useState<string | null>(null);

  // Server data
  const [loadingData, setLoadingData] = useState(false);
  const [summary, setSummary] = useState<DashboardSummary>(EMPTY_SUMMARY);
  const [exams, setExams] = useState<ExamDocument[]>([]);
  const [pdfs, setPdfs] = useState<UploadedPdfRecord[]>([]);
  const [links, setLinks] = useState<PracticeLink[]>([]);
  const [submissions, setSubmissions] = useState<PracticeSubmission[]>([]);

  useEffect(() => {
    const onPopState = () => {
      setPublicShareId(parsePracticeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshAllData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [dashRes, examsRes, pdfsRes, linksRes, subsRes] = await Promise.all([
        api.getDashboard(),
        api.getExams(),
        api.getPdfs(),
        api.getLinks(),
        api.getSubmissions(),
      ]);
      setSummary(dashRes.summary);
      setExams(examsRes.exams);
      setPdfs(pdfsRes.pdfs);
      setLinks(linksRes.links);
      setSubmissions(subsRes.submissions);
    } catch (err) {
      console.error('Failed to refresh teacher data:', err);
    } finally {
      setLoadingData(false);
    }
  }, []);

  // Initialize Teacher Session only when NOT on a direct public parent route
  useEffect(() => {
    if (publicShareId) return;
    api
      .getAuthStatus()
      .then((res) => {
        setPasscodeRequired(res.passcodeRequired);
        setAuthenticated(res.authenticated);
        if (res.token) setTeacherToken(res.token);
        setAuthReady(true);
      })
      .catch(() => {
        setAuthReady(true);
      });
  }, [publicShareId]);

  useEffect(() => {
    if (!publicShareId && authReady && authenticated) {
      void refreshAllData();
    }
  }, [publicShareId, authReady, authenticated, refreshAllData]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await api.unlockTeacher(passcodeInput);
      setTeacherToken(res.token);
      setAuthenticated(true);
      setPasscodeInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Mã giáo viên không đúng.');
    }
  };

  // Direct Public Parent/Student Route (/luyen-tap/:shareId)
  if (publicShareId) {
    return <StudentPracticeView shareId={publicShareId} />;
  }

  // In-App Teacher Preview of Student Practice Mode
  if (previewShareId) {
    return (
      <StudentPracticeView
        shareId={previewShareId}
        isTeacherPreview
        onExitPreview={() => {
          setPreviewShareId(null);
          void refreshAllData();
        }}
      />
    );
  }

  // Teacher Passcode Gate (if TEACHER_ACCESS_CODE env secret is set)
  if (authReady && passcodeRequired && !authenticated) {
    return (
      <div className="min-h-screen bg-[#F7FAFC] flex items-center justify-center p-4">
        <form
          onSubmit={handleUnlock}
          className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 space-y-5"
        >
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">AI TẠO ĐỀ KIỂM TRA THÔNG MINH</h1>
            <p className="text-sm text-slate-600">
              Vui lòng nhập mã truy cập giáo viên để mở khu vực quản lý đề và đáp án.
            </p>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Mã truy cập giáo viên</span>
            <input
              type="password"
              required
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          {authError && <p className="text-xs text-red-600 font-medium">{authError}</p>}
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700"
          >
            Đăng nhập giáo viên
          </button>
        </form>
      </div>
    );
  }

  const selectedExam = selectedExamId ? exams.find((e) => e.id === selectedExamId) || null : null;

  const navItems: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Trang chủ', icon: LayoutDashboard },
    { id: 'recreate', label: 'Tái tạo từ PDF', icon: FileUp },
    { id: 'generate', label: 'Sinh đề mới', icon: FilePlus2 },
    { id: 'library', label: 'Thư viện đề', icon: FolderOpen },
    { id: 'results', label: 'Kết quả luyện tập', icon: ClipboardList },
  ];

  const handleNavClick = (tab: NavTab) => {
    setActiveTab(tab);
    setSelectedExamId(null);
    setMobileMenuOpen(false);
  };

  const handleOpenExam = (examId: string) => {
    setSelectedExamId(examId);
    setActiveTab('library');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGenerateFromExam = (sourceId: string) => {
    setGenerateSourceId(sourceId);
    setSelectedExamId(null);
    setActiveTab('generate');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSeedSample = async () => {
    const res = await api.seedSampleExam();
    await refreshAllData();
    handleOpenExam(res.exam.id);
  };

  const handleSeedSamplePack = async () => {
    await api.seedSamplePack();
    await refreshAllData();
    setSelectedExamId(null);
    setActiveTab('library');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const pendingEssayCount = submissions.filter((s) => s.hasPendingEssays).length;

  return (
    <div className="min-h-screen bg-[#F7FAFC] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30 no-print">
        <div className="p-5 border-b border-slate-100">
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className="flex items-center gap-3 text-left w-full"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold tracking-tight text-slate-900 leading-tight">
                AI TẠO ĐỀ KIỂM TRA
              </p>
              <p className="text-[11px] font-semibold text-blue-700 leading-tight mt-0.5">
                THÔNG MINH
              </p>
            </div>
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id && !selectedExam;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.id === 'results' && pendingEssayCount > 0 && (
                  <span className="text-xs font-mono font-bold text-amber-700 tabular-nums">
                    {pendingEssayCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2">
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <HelpCircle className="w-4 h-4 text-blue-600 shrink-0" />
            Hướng dẫn lưu trữ &amp; bảo mật
          </button>
          <p className="px-3 text-[11px] text-slate-400 leading-relaxed">
            Dành cho giáo viên Tiểu học · GDPT 2018
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full p-4 flex flex-col justify-between z-10">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-extrabold text-slate-900">AI Tạo Đề Thông Minh</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id && !selectedExam;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                        active ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setGuideOpen(true);
              }}
              className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <HelpCircle className="w-4 h-4 text-blue-600" />
              Hướng dẫn lưu trữ &amp; bảo mật
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Clean 3-Zone Top Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-8 h-16 flex items-center justify-between gap-8 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Mở menu điều hướng"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-bold text-slate-900 whitespace-nowrap truncate">
              {selectedExam
                ? `Soạn thảo đề · ${selectedExam.subject} Lớp ${selectedExam.grade}`
                : navItems.find((n) => n.id === activeTab)?.label || 'Trang chủ'}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-500">
            <button
              type="button"
              onClick={() => handleNavClick('recreate')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Tải PDF gốc
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('generate')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Sinh mã đề
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('library')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Thư viện ({summary.totalExams})
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('results')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Bài nộp ({summary.totalSubmissions})
            </button>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => handleNavClick('recreate')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Tải PDF mới
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {selectedExam ? (
            <ExamDetailWorkspace
              exam={selectedExam}
              links={links}
              onBack={() => setSelectedExamId(null)}
              onUpdatedExam={(updated) => {
                setExams((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
              }}
              onRefreshData={refreshAllData}
              onGenerateFromExam={handleGenerateFromExam}
              onOpenPracticePreview={(shareId) => setPreviewShareId(shareId)}
            />
          ) : activeTab === 'dashboard' ? (
            <DashboardView
              summary={summary}
              recentExams={exams.slice(0, 6)}
              recentPdfs={pdfs.slice(0, 6)}
              loading={loadingData}
              onNavigate={(tab) => handleNavClick(tab)}
              onOpenExam={handleOpenExam}
              onSeedSample={handleSeedSample}
              onSeedSamplePack={handleSeedSamplePack}
            />
          ) : activeTab === 'recreate' ? (
            <RecreatePdfView
              pdfs={pdfs}
              onRefreshData={refreshAllData}
              onCreatedExam={(created) => {
                setExams((prev) => [created, ...prev]);
                handleOpenExam(created.id);
              }}
            />
          ) : activeTab === 'generate' ? (
            <GenerateExamView
              exams={exams}
              pdfs={pdfs}
              initialSourceId={generateSourceId}
              onRefreshData={refreshAllData}
              onOpenExam={handleOpenExam}
              onNavigateRecreate={() => handleNavClick('recreate')}
              onSeedSample={handleSeedSample}
              onSeedSamplePack={handleSeedSamplePack}
            />
          ) : activeTab === 'library' ? (
            <LibraryView
              exams={exams}
              pdfs={pdfs}
              links={links}
              onRefreshData={refreshAllData}
              onOpenExam={handleOpenExam}
              onGenerateFromExam={handleGenerateFromExam}
              onOpenPracticePreview={(shareId) => setPreviewShareId(shareId)}
              onNavigateRecreate={() => handleNavClick('recreate')}
              onSeedSamplePack={handleSeedSamplePack}
            />
          ) : (
            <ResultsGradingView submissions={submissions} onRefreshData={refreshAllData} />
          )}
        </main>
      </div>

      <StorageGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
