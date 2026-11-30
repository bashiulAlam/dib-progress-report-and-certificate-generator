"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AppConfig, ExamSession, StudentScore, ExamQuestionSheet } from "@/lib/types";
import {
  Eye,
  FilePlus,
  Save,
  FolderOpen,
  UserPlus,
  Settings,
  Trash2,
  Edit3,
  Check,
  FileText,
  X,
  Plus,
  AlertTriangle,
  Search,
  Printer,
  Award,
  Contact,
  Moon,
  BarChart2,
  Upload,
} from "lucide-react";
import StudentReportCard from "@/components/StudentReportCard";
import { calculateStudentTotal } from "@/lib/utils";
import BulkPrintModal from "@/components/BulkPrintModal";
import CertificateModal from "@/components/CertificateModal";
import IdCardModal from "@/components/IdCardModal";
import ProductiveRamadanView from "@/components/ramadan/ProductiveRamadanView";
import ExamQuestionModal from "@/components/ExamQuestionModal";
import { QuestionSheetPrintable } from "@/components/QuestionSheetPrintable";
import ImportStudentsModal, { ImportedStudent } from "@/components/ImportStudentsModal";

const DRAFT_STORAGE_KEY = "progress_report_unsaved_session";
const ACTIVE_FILE_KEY = "progress_report_active_file";

export default function HomeSPA() {
  // Navigation Tab State
  const [activeTab, setActiveTab] = useState<"progress" | "ramadan">("progress");

  const [config, setConfig] = useState<AppConfig | null>(null);
  const [savedFiles, setSavedFiles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPrintStudent, setSelectedPrintStudent] = useState<StudentScore | null>(null);
  const [showBulkPrintModal, setShowBulkPrintModal] = useState(false);
  const [isCertModalOpen, setIsCertModalOpen] = useState(false);
  const [isIdCardModalOpen, setIsIdCardModalOpen] = useState<boolean>(false);
  const [isQuestionModalOpen, setIsQuestionModalOpen] = useState(false);

  const [activeFileName, setActiveFileName] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(ACTIVE_FILE_KEY) || "";
    }
    return "";
  });

  const [session, setSession] = useState<ExamSession>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          return {
            term: parsed?.term || "",
            date: parsed?.date || new Date().toISOString().split("T")[0],
            students: Array.isArray(parsed?.students) ? parsed.students : [],
          };
        } catch (e) {
          console.error("Failed to parse unsaved draft", e);
        }
      }
    }
    return {
      term: "",
      date: new Date().toISOString().split("T")[0],
      students: [],
    };
  });

  // UI Modals & Form States
  const [showLoadModal, setShowLoadModal] = useState(false);
  const [activeEditIndex, setActiveEditIndex] = useState<number | null>(null);
  const [isNewStudent, setIsNewStudent] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>("");

  // State for delete confirmation modal
  const [studentToDeleteIndex, setStudentToDeleteIndex] = useState<number | null>(null);

  // Filter states for table list & default creation
  const [selectedLevelId, setSelectedLevelId] = useState<string>("ALL");
  const [selectedSubLevelId, setSelectedSubLevelId] = useState<string>("ALL");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);

  // exam print sheet state
  const [activePrintSheet, setActivePrintSheet] = useState<ExamQuestionSheet | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/config").then((res) => (res.ok ? res.json() : null)),
      fetch("/api/drafts").then((res) => (res.ok ? res.json() : [])),
    ])
      .then(([configData, draftsData]) => {
        setMounted(true);
        if (configData) {
          setConfig(configData);
        }
        if (Array.isArray(draftsData)) {
          setSavedFiles(draftsData);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed loading initial app data:", err);
        setLoading(false);
      });
  }, []);

  // Sync state to local storage
  useEffect(() => {
    if (!loading && typeof window !== "undefined") {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(session));
      if (activeFileName) {
        localStorage.setItem(ACTIVE_FILE_KEY, activeFileName);
      } else {
        localStorage.removeItem(ACTIVE_FILE_KEY);
      }
    }
  }, [session, activeFileName, loading]);

  const handleLevelFilterChange = (levelId: string) => {
    setSelectedLevelId(levelId);
    setSelectedSubLevelId("ALL");
  };

  const getFileNameFromTerm = (termName: string) => {
    const cleanTerm = termName.trim().replace(/[/\\?%*:|"<>]/g, "-");
    if (!cleanTerm) return "";
    return cleanTerm.endsWith(".json") ? cleanTerm : `${cleanTerm}.json`;
  };

  const handleManualSave = async () => {
    const targetFileName = getFileNameFromTerm(session.term);
    if (!targetFileName) {
      alert("Please enter a Session Term name (e.g., Term 1 - 2026) before saving.");
      return;
    }
    await saveSessionToFile(session, targetFileName);
  };

  const handleNewSession = () => {
    const confirmReset = window.confirm(
      "Are you sure you want to start a new session? Unsaved changes in the current session will be lost."
    );

    if (confirmReset) {
      setSession({
        term: `Term 1 - ${new Date().getFullYear()}`,
        date: new Date().toISOString().split("T")[0],
        students: [],
      });
      setActiveEditIndex(null);
      setSearchQuery("");
    }
  };

  const saveSessionToFile = async (dataToSave: ExamSession, targetFileName: string) => {
    if (!targetFileName) return;

    try {
      const res = await fetch("/api/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: targetFileName,
          data: dataToSave,
        }),
      });

      if (res.ok) {
        const result = await res.json();
        const savedName = result.filename || targetFileName;
        setActiveFileName(savedName);

        const updatedDrafts = await fetch("/api/drafts").then((r) => (r.ok ? r.json() : []));
        if (Array.isArray(updatedDrafts)) setSavedFiles(updatedDrafts);
      }
    } catch (error) {
      console.error("Failed to save JSON:", error);
    }
  };

  const handleDeleteFile = async (fileToDelete: string) => {
    if (!confirm(`Are you sure you want to delete "${fileToDelete}" permanently?`)) return;

    try {
      const res = await fetch(`/api/drafts?file=${fileToDelete}`, {
        method: "DELETE",
      });

      if (res.ok) {
        setSavedFiles((prev) => prev.filter((f) => f !== fileToDelete));

        if (activeFileName === fileToDelete) {
          setActiveFileName("");
          localStorage.removeItem(ACTIVE_FILE_KEY);
          setSession({
            term: "",
            date: new Date().toISOString().split("T")[0],
            students: [],
          });
          localStorage.removeItem(DRAFT_STORAGE_KEY);
        }
      } else {
        alert("Failed to delete file.");
      }
    } catch (err) {
      console.error("Failed to delete file:", err);
    }
  };

  const confirmDeleteStudent = async () => {
    if (studentToDeleteIndex === null) return;

    const currentStudents = Array.isArray(session?.students) ? session.students : [];
    const updated = currentStudents.filter((_, i) => i !== studentToDeleteIndex);
    const updatedSession = { ...session, students: updated };

    setSession(updatedSession);

    const currentFileName = getFileNameFromTerm(session.term);
    if (currentFileName) {
      await saveSessionToFile(updatedSession, currentFileName);
    }

    setStudentToDeleteIndex(null);
  };

  const openNewStudentModal = () => {
    if (!config || config.levels.length === 0) return;

    const initialLevelId = selectedLevelId !== "ALL" ? selectedLevelId : config.levels[0].id;
    const levelConfig = config.levels.find((l) => l.id === initialLevelId);

    let initialSubLevelId: string | undefined = undefined;
    if (levelConfig?.subLevels && levelConfig.subLevels.length > 0) {
      initialSubLevelId = selectedSubLevelId !== "ALL" ? selectedSubLevelId : levelConfig.subLevels[0].id;
    }

    const newStudent: StudentScore = {
      studentId: `std_${Date.now()}`,
      firstName: "",
      familyName: "",
      level: initialLevelId,
      subLevel: initialSubLevelId,
      scores: {},
      syllabi: {},
      totalScore: 0,
      maxPossibleScore: 0,
    };

    const currentStudents = Array.isArray(session?.students) ? session.students : [];
    setSession((prev) => ({ ...prev, students: [...currentStudents, newStudent] }));
    setActiveEditIndex(currentStudents.length);
    setIsNewStudent(true);
    setValidationError(null);
  };

  const handleScoreChange = (fieldId: string, value: string, isGradeType = false) => {
    if (activeEditIndex === null || !config || !session?.students) return;

    const updatedStudents = [...session.students];
    const student = { ...updatedStudents[activeEditIndex] };
    const updatedScores = { ...student.scores };

    const trimmed = value.trim();

    if (trimmed === "") {
      delete updatedScores[fieldId];
    } else if (isGradeType) {
      updatedScores[fieldId] = trimmed;
    } else {
      const num = Number(trimmed);
      if (!isNaN(num)) {
        updatedScores[fieldId] = num;
      } else {
        delete updatedScores[fieldId];
      }
    }

    student.scores = updatedScores;
    const levelConfig = config.levels.find((l) => l.id === student.level);

    const {
      totalScore,
      maxPossibleScore,
      academicPercent,
      classPerformancePercent,
    } = calculateStudentTotal(student, levelConfig, config);

    student.totalScore = totalScore;
    student.maxPossibleScore = maxPossibleScore;
    student.academicPercent = academicPercent;
    student.classPerformancePercent = classPerformancePercent;

    updatedStudents[activeEditIndex] = student;
    setSession({ ...session, students: updatedStudents });
  };

  const handleSyllabusChange = (subjectId: string, value: string) => {
    if (activeEditIndex === null || !session?.students) return;

    const updatedStudents = [...session.students];
    const student = { ...updatedStudents[activeEditIndex] };
    const updatedSyllabi = { ...(student.syllabi || {}) };

    if (value.trim() === "") {
      delete updatedSyllabi[subjectId];
    } else {
      updatedSyllabi[subjectId] = value;
    }

    student.syllabi = updatedSyllabi;
    updatedStudents[activeEditIndex] = student;
    setSession({ ...session, students: updatedStudents });
  };

  const validateAndSaveEntry = async (addAnother = false) => {
    if (activeEditIndex === null || !config || !session?.students) return false;
    const student = session.students[activeEditIndex];
    const levelConfig = config.levels.find((l) => l.id === student.level);
    const isMadaniNesabLevel = student.level === "madani_nesab";

    if (!student.firstName.trim() || !student.familyName.trim()) {
      setValidationError("First and family names are required.");
      return false;
    }

    if (levelConfig) {
      for (const sub of levelConfig.subjects) {
        if (sub.subCategories && sub.evaluationType !== "grade") {
          for (const subCat of sub.subCategories) {
            const val = student.scores[subCat.id];
            if (val === undefined) {
              setValidationError(`Field '${subCat.name}' in ${sub.name} cannot be empty.`);
              return false;
            }
            if (typeof val === "number" && (val < 0 || val > subCat.maxPoints)) {
              setValidationError(`'${subCat.name}' in ${sub.name} must be between 0 and ${subCat.maxPoints}.`);
              return false;
            }
          }
        } else {
          const val = student.scores[sub.id];
          if (!sub.isOptional && (val === undefined || val === "")) {
            setValidationError(`Mandatory subject '${sub.name}' cannot be empty.`);
            return false;
          }
          if (sub.evaluationType !== "grade" && typeof val === "number" && (val < 0 || (sub.maxPoints && val > sub.maxPoints))) {
            setValidationError(`'${sub.name}' must be between 0 and ${sub.maxPoints}.`);
            return false;
          }
        }
      }
    }

    if (!isMadaniNesabLevel && config.coCurricular?.activities) {
      for (const act of config.coCurricular.activities) {
        const val = student.scores[act.id];
        if (typeof val === "number" && (val < 0 || val > act.maxPoints)) {
          setValidationError(`Co-curricular activity '${act.name}' must be between 0 and ${act.maxPoints}.`);
          return false;
        }
      }
    }

    const updatedSession = { ...session };
    setValidationError(null);

    const fileName = getFileNameFromTerm(updatedSession.term);
    if (fileName) {
      await saveSessionToFile(updatedSession, fileName);
    }

    if (addAnother) {
      const newStudent: StudentScore = {
        studentId: `std_${Date.now()}`,
        firstName: "",
        familyName: "",
        level: student.level,
        subLevel: student.subLevel,
        scores: {},
        syllabi: {},
        totalScore: 0,
        maxPossibleScore: 0,
      };
      setSession((prev) => ({ ...prev, students: [...prev.students, newStudent] }));
      setActiveEditIndex(updatedSession.students.length);
      setIsNewStudent(true);
    } else {
      setIsNewStudent(false);
      setActiveEditIndex(null);
    }

    return true;
  };

  const cancelEdit = () => {
    if (activeEditIndex !== null && isNewStudent && session?.students) {
      setSession((prev) => ({
        ...prev,
        students: prev.students.filter((_, i) => i !== activeEditIndex),
      }));
    }
    setIsNewStudent(false);
    setActiveEditIndex(null);
    setValidationError(null);
  };

  const handleImportedStudents = (importedStudents: ImportedStudent[]) => {
    if (!config) return;

    const importedScores = importedStudents.map((student) => {
      const levelConfig = config.levels.find((level) => level.id === student.level);
      const newStudent: StudentScore = {
        studentId: `std_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        firstName: student.firstName,
        familyName: student.familyName,
        level: student.level,
        subLevel: student.subLevel,
        scores: {},
        syllabi: {},
        totalScore: 0,
        maxPossibleScore: 0,
      };

      const totals = calculateStudentTotal(newStudent, levelConfig, config);
      newStudent.totalScore = totals.totalScore;
      newStudent.maxPossibleScore = totals.maxPossibleScore;
      newStudent.academicPercent = totals.academicPercent;
      newStudent.classPerformancePercent = totals.classPerformancePercent;
      return newStudent;
    });

    const updatedSession = {
      ...session,
      students: [...(Array.isArray(session.students) ? session.students : []), ...importedScores],
    };

    setSession(updatedSession);
    const fileName = getFileNameFromTerm(updatedSession.term);
    if (fileName) void saveSessionToFile(updatedSession, fileName);
  };

  if (loading || !config) return <div className="p-8 font-medium">Loading Application...</div>;

  const currentStudents = Array.isArray(session?.students) ? session.students : [];

  const filteredStudents = currentStudents.filter((std) => {
    if (selectedLevelId !== "ALL" && std.level !== selectedLevelId) return false;
    if (selectedSubLevelId !== "ALL" && std.subLevel !== selectedSubLevelId) return false;

    if (searchQuery.trim() !== "") {
      const fullName = `${std.firstName} ${std.familyName}`.toLowerCase();
      if (!fullName.includes(searchQuery.toLowerCase().trim())) {
        return false;
      }
    }

    return true;
  });

  const currentStudent =
    activeEditIndex !== null && activeEditIndex < currentStudents.length
      ? currentStudents[activeEditIndex]
      : null;

  const isMadaniNesabLevel = currentStudent?.level === "madani_nesab";

  const currentLevelConfig = currentStudent
    ? config.levels.find((l) => l.id === currentStudent.level)
    : null;

  const activeLevelFilterConfig = config.levels.find((l) => l.id === selectedLevelId);

  const activeDisplayFile = getFileNameFromTerm(session.term) || activeFileName || "Unsaved";

  const studentPendingDelete =
    studentToDeleteIndex !== null && studentToDeleteIndex < currentStudents.length
      ? currentStudents[studentToDeleteIndex]
      : null;

  // State for controlling the printable exam sheet data
  const handleGeneratePrint = (sheet: ExamQuestionSheet) => {
    setActivePrintSheet(sheet);
    // Modal stays open because we don't set isQuestionModalOpen(false)

    // Trigger normal in-app printing via portal
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setTimeout(() => {
          window.print();
        }, 300);
      });
    });
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8 print:hidden">
      {/* Header Bar */}
      <div className="max-w-7xl mx-auto flex justify-between items-center mb-8 bg-white p-6 rounded-lg border shadow-xs">
        {/* Left Column: Logo + Academy Name */}
        <div className="flex flex-col items-center gap-1">
          <img
            src="/assets/dib-logo.png"
            alt="Academy Logo"
            className="h-16 w-auto object-contain"
          />
          <h2 className="text-sm font-semibold text-gray-700">
            Darul Ihsan Berlin e.V.
          </h2>
        </div>

        <div className="flex flex-col items-center gap-1">
          <h2 className="text-4xl font-semibold text-gray-700">
            {config.academyName}
          </h2>
        </div>

        {/* Right Column: Title + Current File + Question Sheet Action */}
        <div className="flex flex-col items-end gap-2">
          <h1 className="text-2xl font-bold text-amber-900">
            {activeTab === "progress"
              ? "Progress Report and Certificate Generator"
              : "Productive Ramadan for Kids Result Generator"}
          </h1>
          <div className="flex items-center gap-3">
            {activeTab === "progress" && (
              <p className="text-xs text-gray-500">
                Current File:{" "}
                <span className="font-semibold text-blue-600">{activeDisplayFile}</span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Layered Control Panel */}
      <div className="max-w-7xl mx-auto mb-8 space-y-4">
        {/* Primary Tab Group Layer */}
        <div className="flex flex-wrap justify-center items-center gap-3 bg-white p-4 rounded-lg border shadow-xs">
          <button
            type="button"
            disabled={activeTab === "progress"}
            onClick={() => setActiveTab("progress")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-md text-sm font-semibold transition-all shadow-xs ${activeTab === "progress"
              ? "bg-blue-600 text-white cursor-default"
              : "bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300 cursor-pointer"
              }`}
          >
            <BarChart2 className="w-4 h-4" />
            <span>Progress Reports</span>
          </button>

          <button
            onClick={() => setIsQuestionModalOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-md transition-colors shadow-xs cursor-pointer"
          >
            <FileText size={14} />
            <span>Semester Final Question</span>
          </button>

          <button
            type="button"
            disabled={activeTab === "ramadan"}
            onClick={() => setActiveTab("ramadan")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-md text-sm font-semibold transition-all shadow-xs ${activeTab === "ramadan"
              ? "bg-amber-500 text-slate-950 font-bold cursor-default"
              : "bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-300 cursor-pointer"
              }`}
          >
            <Moon className="w-4 h-4 text-amber-600" />
            <span>Productive Ramadan Report</span>
          </button>

          <button
            type="button"
            onClick={() => setIsIdCardModalOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-md transition-colors shadow-xs cursor-pointer"
          >
            <Contact className="h-4 w-4" />
            <span>ID Card Generator</span>
          </button>
        </div>

        {/* Secondary Sub-Layer Action Buttons (Progress Report Specific) */}
        {activeTab === "progress" && (
          <div className="flex flex-wrap justify-center items-center gap-3 bg-white p-3 rounded-lg border shadow-xs border-t-2 border-t-blue-500">
            <button
              onClick={handleNewSession}
              className="flex items-center gap-2 bg-gray-800 hover:bg-gray-700 text-gray-200 px-4 py-2 rounded-md text-sm font-medium transition-colors border border-gray-700 shadow-xs cursor-pointer"
              title="Clear current session and start a new batch"
            >
              <FilePlus className="h-4 w-4 text-emerald-400" />
              <span>New Session</span>
            </button>

            <button
              onClick={() => setShowLoadModal(true)}
              className="flex items-center gap-2 bg-red-800 hover:bg-red-700 text-gray-200 px-4 py-2 rounded-md text-sm font-medium transition-colors border border-gray-700 shadow-xs cursor-pointer"
            >
              <FolderOpen size={16} /> Open Files
            </button>

            <button
              onClick={handleManualSave}
              className="flex items-center gap-2 bg-blue-800 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors shadow-xs cursor-pointer"
            >
              <Save size={16} /> Save JSON
            </button>

            <button
              type="button"
              onClick={() => {
                window.location.assign("/admin");
              }}
              className="flex items-center gap-2 bg-green-800 hover:bg-green-700 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors shadow-xs cursor-pointer"
            >
              <Settings size={16} /> Admin Panel
            </button>
          </div>
        )}
      </div>

      {/* DYNAMIC TAB CONTENT */}
      {activeTab === "ramadan" ? (
        <div className="max-w-7xl mx-auto">
          <ProductiveRamadanView />
        </div>
      ) : (
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Controls / Filter Bar */}
          <div className="bg-white p-4 rounded-lg border shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex gap-4 flex-1">
              <input
                type="text"
                value={session.term || ""}
                onChange={(e) => setSession({ ...session, term: e.target.value })}
                className="border p-2 rounded text-sm w-72"
                placeholder="Session Term (e.g. Term 1 - 2026)"
              />
              <input
                type="date"
                value={session.date || ""}
                onChange={(e) => setSession({ ...session, date: e.target.value })}
                className="border p-2 rounded text-sm"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={openNewStudentModal}
                className="flex items-center gap-1 bg-blue-600 text-white px-4 py-2 rounded text-sm hover:bg-blue-700 font-medium cursor-pointer"
              >
                <UserPlus size={16} /> Add Student Result
              </button>
              <button
                onClick={() => setShowImportModal(true)}
                className="flex items-center gap-1.5 rounded border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-100 cursor-pointer"
              >
                <Upload size={16} /> Import CSV/XLSX
              </button>
            </div>

            <button
              onClick={() => setShowBulkPrintModal(true)}
              className="flex items-center gap-1.5 border border-gray-300 bg-white text-gray-700 px-3.5 py-2 rounded text-sm hover:bg-gray-50 font-medium shadow-xs cursor-pointer"
            >
              <Printer size={16} className="text-blue-600" /> Bulk Print Reports
            </button>

            <button
              onClick={() => setIsCertModalOpen(true)}
              className="flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white font-medium px-3.5 py-2 rounded-md text-sm transition-colors shadow-sm cursor-pointer"
            >
              <Award className="h-4 w-4" />
              <span>Certificates</span>
            </button>
          </div>

          {/* Dedicated Search & Filter Bar */}
          <div className="bg-white p-4 rounded-lg border shadow-xs flex items-center justify-between gap-4">
            {/* Search Bar Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search student by name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-8 border border-gray-300 p-2 rounded-md text-sm w-full focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-2.5 text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {/* Level / Sub-Level Dropdown Filters */}
            <div className="flex items-center gap-2 bg-gray-50 p-1.5 border border-gray-200 rounded-md">
              <span className="text-xs text-gray-500 px-2 font-medium">Filter:</span>
              <select
                value={selectedLevelId}
                onChange={(e) => handleLevelFilterChange(e.target.value)}
                className="border-none bg-transparent text-sm font-medium text-gray-700 focus:ring-0 cursor-pointer"
              >
                <option value="ALL">All Levels</option>
                {config.levels.map((lvl) => (
                  <option key={lvl.id} value={lvl.id}>
                    {lvl.name}
                  </option>
                ))}
              </select>

              {activeLevelFilterConfig?.subLevels && activeLevelFilterConfig.subLevels.length > 0 && (
                <select
                  value={selectedSubLevelId}
                  onChange={(e) => setSelectedSubLevelId(e.target.value)}
                  className="border-none bg-transparent text-sm font-medium text-blue-900 focus:ring-0 cursor-pointer border-l border-gray-300 pl-2"
                >
                  <option value="ALL">All Sub-Levels</option>
                  {activeLevelFilterConfig.subLevels.map((subLvl) => (
                    <option key={subLvl.id} value={subLvl.id}>
                      {subLvl.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Compact Table View */}
          <div className="bg-white rounded-lg border shadow-xs overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b text-gray-600">
                <tr>
                  <th className="p-4">Student Name</th>
                  <th className="p-4">Level</th>
                  <th className="p-4">Sub-Level</th>
                  <th className="p-4">Score Total</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-gray-500">
                      {currentStudents.length === 0
                        ? 'No results added yet. Enter a Session Term and click "Add Student Result".'
                        : 'No student results match the selected filter criteria.'}
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((std) => {
                    const originalIndex = currentStudents.findIndex((s) => s.studentId === std.studentId);
                    const levelObj = config.levels.find((l) => l.id === std.level);
                    const subLevelObj = levelObj?.subLevels?.find((sl) => sl.id === std.subLevel);

                    return (
                      <tr key={std.studentId} className="hover:bg-gray-50">
                        <td className="p-4 font-medium">
                          {std.firstName} {std.familyName}
                        </td>
                        <td className="p-4">{levelObj?.name || "-"}</td>
                        <td className="p-4">
                          {subLevelObj ? (
                            <span className="bg-blue-100 text-blue-800 font-semibold px-2 py-0.5 rounded text-xs">
                              {subLevelObj.name}
                            </span>
                          ) : (
                            <span className="text-gray-400">-</span>
                          )}
                        </td>
                        <td className="p-4 font-bold text-emerald-700">
                          {std.totalScore} / {std.maxPossibleScore}
                        </td>
                        <td className="p-4 text-right space-x-2">
                          <button
                            onClick={() => setSelectedPrintStudent(std)}
                            className="p-1 border rounded hover:bg-blue-50 text-blue-600 cursor-pointer"
                            title="Preview & Print Report Card"
                          >
                            <Eye size={16} />
                          </button>

                          <button
                            onClick={() => {
                              setActiveEditIndex(originalIndex);
                              setIsNewStudent(false);
                              setValidationError(null);
                            }}
                            className="p-1 border rounded hover:bg-gray-100 text-gray-600 cursor-pointer"
                          >
                            <Edit3 size={16} />
                          </button>
                          <button
                            onClick={() => setStudentToDeleteIndex(originalIndex)}
                            className="p-1 border rounded hover:bg-red-50 text-red-600 cursor-pointer"
                            title="Delete Student Result"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {studentToDeleteIndex !== null && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full shadow-xl border border-gray-200">
            <div className="flex items-center gap-3 text-red-600 mb-4">
              <div className="rounded-full bg-red-100 p-2">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">Schüler löschen</h3>
            </div>

            <p className="text-sm text-gray-600 leading-relaxed mb-6">
              Bist du sicher, dass du das Ergebnis von{" "}
              <span className="font-semibold text-gray-900">
                {studentPendingDelete ? `${studentPendingDelete.firstName} ${studentPendingDelete.familyName}` : "diesen Schüler"}
              </span>{" "}
              löschen möchtest? Diese Aktion kann nicht rückgängig gemacht werden.
            </p>

            <div className="flex justify-end gap-3">
              <button
                onClick={() => setStudentToDeleteIndex(null)}
                className="px-4 py-2 border rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Abbrechen
              </button>
              <button
                onClick={confirmDeleteStudent}
                className="px-4 py-2 bg-red-600 text-white rounded-md text-sm font-medium hover:bg-red-700 cursor-pointer"
              >
                Endgültig löschen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Student Entry Modal */}
      {currentStudent && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-lg p-6 max-w-3xl w-full space-y-4 my-8">
            <h3 className="text-lg font-bold border-b pb-2">Student Score Entry</h3>

            {validationError && (
              <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded text-sm">
                {validationError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <input
                type="text"
                placeholder="First Name *"
                value={currentStudent.firstName}
                onChange={(e) => {
                  if (activeEditIndex === null) return;
                  const updated = [...currentStudents];
                  updated[activeEditIndex].firstName = e.target.value;
                  setSession({ ...session, students: updated });
                }}
                className="border p-2 rounded text-sm"
              />
              <input
                type="text"
                placeholder="Family Name *"
                value={currentStudent.familyName}
                onChange={(e) => {
                  if (activeEditIndex === null) return;
                  const updated = [...currentStudents];
                  updated[activeEditIndex].familyName = e.target.value;
                  setSession({ ...session, students: updated });
                }}
                className="border p-2 rounded text-sm"
              />
            </div>

            {/* Level and Sub-Level Selectors */}
            <div className="grid grid-cols-2 gap-4 bg-gray-50 p-3 rounded border">
              <div>
                <label className="text-xs font-semibold block text-gray-700 mb-1">Level</label>
                <select
                  value={currentStudent.level}
                  onChange={(e) => {
                    if (activeEditIndex === null) return;
                    const newLevelId = e.target.value;
                    const updatedLevel = config.levels.find((l) => l.id === newLevelId);
                    const updated = [...currentStudents];
                    const student = { ...updated[activeEditIndex] };
                    student.level = newLevelId;
                    student.subLevel = updatedLevel?.subLevels?.length
                      ? updatedLevel.subLevels[0].id
                      : undefined;

                    const {
                      totalScore,
                      maxPossibleScore,
                      academicPercent,
                      classPerformancePercent,
                    } = calculateStudentTotal(student, updatedLevel, config);

                    student.totalScore = totalScore;
                    student.maxPossibleScore = maxPossibleScore;
                    student.academicPercent = academicPercent;
                    student.classPerformancePercent = classPerformancePercent;

                    updated[activeEditIndex] = student;
                    setSession({ ...session, students: updated });
                  }}
                  className="w-full border p-1.5 rounded text-sm bg-white cursor-pointer"
                >
                  {config.levels.map((lvl) => (
                    <option key={lvl.id} value={lvl.id}>
                      {lvl.name}
                    </option>
                  ))}
                </select>
              </div>

              {currentLevelConfig?.subLevels && currentLevelConfig.subLevels.length > 0 && (
                <div>
                  <label className="text-xs font-semibold block text-gray-700 mb-1">Sub-Level</label>
                  <select
                    value={currentStudent.subLevel || ""}
                    onChange={(e) => {
                      if (activeEditIndex === null) return;
                      const updated = [...currentStudents];
                      updated[activeEditIndex].subLevel = e.target.value;
                      setSession({ ...session, students: updated });
                    }}
                    className="w-full border p-1.5 rounded text-sm bg-white font-medium text-blue-900 cursor-pointer"
                  >
                    {currentLevelConfig.subLevels.map((subLvl) => (
                      <option key={subLvl.id} value={subLvl.id}>
                        {subLvl.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Block by Block Subject Section */}
            {currentLevelConfig && (
              <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
                {currentLevelConfig.subjects.map((sub) => {
                  const isGrade = sub.evaluationType === "grade";

                  return (
                    <div key={sub.id} className="border rounded-lg p-3 bg-gray-50/50 space-y-2">
                      <div className="flex items-center justify-between border-b pb-1">
                        <h4 className="font-semibold text-sm text-gray-800">{sub.name}</h4>
                        {isGrade && (
                          <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                            Grade Evaluation
                          </span>
                        )}
                      </div>

                      {isGrade ? (
                        <div className="bg-white p-2 rounded border max-w-sm">
                          <label className="text-xs font-medium block text-gray-700 mb-1">
                            Select Grade {!sub.isOptional && "*"}
                          </label>
                          <select
                            value={String(currentStudent.scores[sub.id] ?? "")}
                            onChange={(e) => handleScoreChange(sub.id, e.target.value, true)}
                            className="w-full border p-1 rounded text-sm bg-white font-medium cursor-pointer"
                          >
                            <option value="">Select Grade...</option>
                            {sub.gradeOptions?.map((grade) => (
                              <option key={grade} value={grade}>
                                {grade}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : sub.subCategories ? (
                        <div className="grid grid-cols-2 gap-3">
                          {sub.subCategories.map((subCat) => (
                            <div key={subCat.id} className="bg-white p-2 rounded border">
                              <label className="text-xs font-medium block text-gray-700">
                                {subCat.name} (Max {subCat.maxPoints}) *
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                placeholder="Points or n.z."
                                value={currentStudent.scores[subCat.id] ?? ""}
                                onChange={(e) => handleScoreChange(subCat.id, e.target.value)}
                                className="w-full border p-1 rounded mt-1 text-sm"
                              />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="bg-white p-2 rounded border max-w-sm">
                          <label className="text-xs font-medium block text-gray-700">
                            {sub.name} Score (Max {sub.maxPoints}) {!sub.isOptional && "*"}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            placeholder="Points or n.z."
                            value={currentStudent.scores[sub.id] ?? ""}
                            onChange={(e) => handleScoreChange(sub.id, e.target.value)}
                            className="w-full border p-1 rounded mt-1 text-sm"
                          />
                        </div>
                      )}

                      {/* Custom Syllabus Text Input Field */}
                      {sub.hasCustomSyllabus && (
                        <div className="pt-2 border-t border-gray-200">
                          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block mb-1">
                            Lehrplan / Custom Syllabus
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Juz 29 - Surah Al-Mulk, Verses 1-15"
                            value={currentStudent.syllabi?.[sub.id] ?? ""}
                            onChange={(e) => handleSyllabusChange(sub.id, e.target.value)}
                            className="w-full border p-1.5 rounded text-xs bg-white"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Co-Curricular Block */}
                {!isMadaniNesabLevel && config.coCurricular?.activities && config.coCurricular.activities.length > 0 && (
                  <div className="border border-blue-200 rounded-lg p-3 bg-blue-50/30 space-y-2">
                    <h4 className="font-semibold text-sm text-blue-900 border-b border-blue-200 pb-1">
                      Co-Curricular Activities
                    </h4>
                    <div className="grid grid-cols-2 gap-3">
                      {config.coCurricular.activities.map((act) => (
                        <div key={act.id} className="bg-white p-2 rounded border border-blue-100">
                          <label className="text-xs font-medium block text-blue-950">
                            {act.name} (Max {act.maxPoints})
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            placeholder="Points or n.z."
                            value={currentStudent.scores[act.id] ?? ""}
                            onChange={(e) => handleScoreChange(act.id, e.target.value)}
                            className="w-full border p-1 rounded mt-1 text-sm"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-between items-center border-t pt-4">
              <span className="font-bold text-emerald-700 text-lg">
                Total: {currentStudent.totalScore} / {currentStudent.maxPossibleScore}
              </span>

              <div className="flex gap-2">
                <button
                  onClick={cancelEdit}
                  className="px-4 py-2 border rounded text-sm text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => validateAndSaveEntry(true)}
                  className="flex items-center gap-1 bg-blue-600 text-white px-4 py-2 rounded text-sm hover:bg-blue-700 cursor-pointer"
                >
                  <Plus size={16} /> Save & Add Another
                </button>
                <button
                  onClick={() => validateAndSaveEntry(false)}
                  className="flex items-center gap-1 bg-emerald-700 text-white px-4 py-2 rounded text-sm hover:bg-emerald-800 cursor-pointer"
                >
                  <Check size={16} /> Save Student Result
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Open/Delete Modal */}
      {showLoadModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full">
            <div className="flex justify-between items-center mb-4 border-b pb-2">
              <h3 className="text-lg font-bold">Saved Session Files</h3>
              <button
                onClick={() => setShowLoadModal(false)}
                className="p-1 text-gray-400 hover:text-gray-700 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto mb-4">
              {savedFiles.length === 0 ? (
                <p className="text-center text-sm text-gray-500 py-4">No saved JSON files found.</p>
              ) : (
                savedFiles.map((file) => (
                  <div
                    key={file}
                    className="flex items-center justify-between border rounded hover:bg-blue-50/50 p-2 text-sm"
                  >
                    <button
                      onClick={async () => {
                        const res = await fetch(`/api/drafts?file=${file}`);
                        if (res.ok) {
                          const loadedData = await res.json();
                          setSession({
                            term: loadedData?.term || file.replace(/\.json$/, ""),
                            date: loadedData?.date || new Date().toISOString().split("T")[0],
                            students: Array.isArray(loadedData?.students) ? loadedData.students : [],
                          });
                          setActiveFileName(file);
                        }
                        setShowLoadModal(false);
                      }}
                      className="flex items-center gap-2 text-left flex-1 font-medium text-gray-800 hover:text-blue-600 cursor-pointer"
                    >
                      <FileText size={16} className="text-blue-600 shrink-0" /> {file}
                    </button>
                    <button
                      onClick={() => handleDeleteFile(file)}
                      className="text-red-500 hover:text-red-700 p-1 hover:bg-red-50 rounded shrink-0 cursor-pointer"
                      title="Delete File"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))
              )}
            </div>
            <button
              onClick={() => setShowLoadModal(false)}
              className="w-full border p-2 rounded text-sm text-gray-600 hover:bg-gray-50 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {selectedPrintStudent && (
        <StudentReportCard
          student={selectedPrintStudent}
          session={session}
          config={config}
          onClose={() => setSelectedPrintStudent(null)}
        />
      )}

      {/* Bulk Print Modal */}
      <BulkPrintModal
        isOpen={showBulkPrintModal}
        onClose={() => setShowBulkPrintModal(false)}
        session={session}
        config={config}
        defaultLevelId={selectedLevelId}
        defaultSubLevelId={selectedSubLevelId}
      />

      {/* Certificate Modal */}
      <CertificateModal
        isOpen={isCertModalOpen}
        onClose={() => setIsCertModalOpen(false)}
        session={session}
        config={config}
      />

      {/* ID Card Modal */}
      <IdCardModal
        isOpen={isIdCardModalOpen}
        onClose={() => setIsIdCardModalOpen(false)}
        defaultAcademyName={config.academyName}
      />

      {/* Exam Question Sheet Generator Input Modal */}
      {isQuestionModalOpen && (
        <ExamQuestionModal
          config={config}
          onClose={() => setIsQuestionModalOpen(false)}
          onGeneratePrint={handleGeneratePrint}
        />
      )}

      {/* Printable Sheet View - Portaled to document.body */}
      {mounted &&
        activePrintSheet &&
        createPortal(
          <div className="hidden print:block print:absolute print:left-0 print:top-0 print:w-full print:bg-white print:z-[99999]">
            <QuestionSheetPrintable
              sheet={activePrintSheet}
              config={config}
            />
          </div>,
          document.body
        )}

      {/* Import Students Modal */}
      <ImportStudentsModal
        config={config}
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImport={handleImportedStudents}
      />
    </div>
  );
}