import { useState } from 'react';
import { ExamScreen } from './components/ExamScreen';
import { Header } from './components/Header';
import { ResultScreen } from './components/ResultScreen';
import { TeacherAuthModal } from './components/TeacherAuthModal';
import { TeacherPanel } from './components/TeacherPanel';
import { WelcomeScreen } from './components/WelcomeScreen';
import { SCHOOL_CONFIG, STORAGE_KEYS } from './config';
import { DEFAULT_QUESTIONS } from './data/questions';
import type { ExamResult, ExamStage, Question, StudentIdentity } from './types';

export default function App() {
  const [stage, setStage] = useState<ExamStage>(1);
  const [prevStage, setPrevStage] = useState<ExamStage>(1);
  const [studentIdentity, setStudentIdentity] = useState<StudentIdentity | null>(null);
  const [examResult, setExamResult] = useState<ExamResult | null>(null);

  const [questions, setQuestions] = useState<Question[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.QUESTIONS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === DEFAULT_QUESTIONS.length) {
          return parsed as Question[];
        }
      }
    } catch {
      // Fallback to default questions
    }
    return DEFAULT_QUESTIONS;
  });

  const [allowReview, setAllowReview] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.ALLOW_REVIEW) === 'true';
    } catch {
      return false;
    }
  });

  const [strictSecurityMode, setStrictSecurityMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STRICT_MODE);
      if (saved !== null) return saved === 'true';
    } catch {
      // Default true
    }
    return true;
  });

  const [teacherAuthed, setTeacherAuthed] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const handleOpenTeacherPanel = () => {
    if (teacherAuthed) {
      setPrevStage(stage);
      setStage(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setShowAuthModal(true);
    }
  };

  const handleBackToStudentView = () => {
    setStage(prevStage === 4 ? 1 : prevStage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateQuestion = (updated: Question) => {
    setQuestions((prev) => {
      const next = prev.map((q) => (q.id === updated.id ? updated : q));
      try {
        localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const handleResetDefaultQuestions = () => {
    setQuestions(DEFAULT_QUESTIONS);
    try {
      localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(DEFAULT_QUESTIONS));
    } catch {
      // Ignore storage error
    }
  };

  const handleToggleAllowReview = (val: boolean) => {
    setAllowReview(val);
    try {
      localStorage.setItem(STORAGE_KEYS.ALLOW_REVIEW, String(val));
    } catch {
      // Ignore storage error
    }
  };

  const handleToggleStrictMode = (val: boolean) => {
    setStrictSecurityMode(val);
    try {
      localStorage.setItem(STORAGE_KEYS.STRICT_MODE, String(val));
    } catch {
      // Ignore storage error
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        currentStage={stage}
        onOpenTeacherPanel={handleOpenTeacherPanel}
        onBackToStudentView={handleBackToStudentView}
      />

      <main className="flex-1">
        {stage === 1 && (
          <WelcomeScreen
            onStartExam={(identity) => {
              setStudentIdentity(identity);
              setStage(2);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            initialIdentity={studentIdentity || undefined}
            strictSecurityMode={strictSecurityMode}
            totalQuestions={questions.length}
          />
        )}

        {stage === 2 && studentIdentity && (
          <ExamScreen
            student={studentIdentity}
            questions={questions}
            strictSecurityMode={strictSecurityMode}
            onFinishExam={(result) => {
              setExamResult(result);
              setStage(3);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {stage === 3 && examResult && (
          <ResultScreen
            result={examResult}
            questions={questions}
            allowReview={allowReview}
            onRestart={() => {
              setExamResult(null);
              setStage(1);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {stage === 4 && (
          <TeacherPanel
            questions={questions}
            onUpdateQuestion={handleUpdateQuestion}
            onResetDefaultQuestions={handleResetDefaultQuestions}
            allowReview={allowReview}
            onToggleAllowReview={handleToggleAllowReview}
            strictSecurityMode={strictSecurityMode}
            onToggleStrictSecurityMode={handleToggleStrictMode}
          />
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-5 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="font-semibold text-slate-700">{SCHOOL_CONFIG.SEKOLAH}</span>
          <span>
            {SCHOOL_CONFIG.MATA_PELAJARAN} · Kelas {SCHOOL_CONFIG.KELAS} · KKTP{' '}
            {SCHOOL_CONFIG.KKTP}
          </span>
        </div>
      </footer>

      <TeacherAuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onSuccess={() => {
          setTeacherAuthed(true);
          setShowAuthModal(false);
          setPrevStage(stage);
          setStage(4);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
}
