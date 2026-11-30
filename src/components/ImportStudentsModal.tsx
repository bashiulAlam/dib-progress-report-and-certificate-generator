"use client";

import { useRef, useState } from "react";
import { AppConfig } from "@/lib/types";
import { Upload, X, AlertTriangle, Check } from "lucide-react";
import * as XLSX from "xlsx";

export interface ImportedStudent {
  firstName: string;
  familyName: string;
  level: string;
  subLevel?: string;
}

interface ImportStudentsModalProps {
  config: AppConfig;
  open: boolean;
  onClose: () => void;
  onImport: (students: ImportedStudent[]) => void;
}

const normalizeHeader = (value: unknown) =>
  String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

export default function ImportStudentsModal({ config, open, onClose, onImport }: ImportStudentsModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<ImportedStudent[]>([]);
  const [invalidRows, setInvalidRows] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const reset = () => {
    setFileName("");
    setPreview([]);
    setInvalidRows([]);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const close = () => {
    reset();
    onClose();
  };

  const findHeader = (headers: string[], aliases: string[]) => {
    const normalizedHeaders = headers.map(normalizeHeader);
    return normalizedHeaders.findIndex((header) =>
      aliases.some((alias) => header === normalizeHeader(alias))
    );
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setError(null);
    setPreview([]);
    setInvalidRows([]);

    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!firstSheet) throw new Error("The selected file does not contain a readable worksheet.");

      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
        defval: "",
        raw: false,
      });

      if (rows.length === 0) throw new Error("No student rows were found in the first worksheet.");

      const headers = Object.keys(rows[0]);
      const familyIndex = findHeader(headers, ["FamilyName", "Family Name", "LastName", "Last Name", "Nachname"]);
      const firstIndex = findHeader(headers, ["FirstName", "First Name", "Vorname"]);
      const levelIndex = findHeader(headers, ["Semester", "Level", "Stufe"]);

      if (familyIndex < 0 || firstIndex < 0 || levelIndex < 0) {
        throw new Error(
          `Required columns could not be identified. Found: ${headers.join(", ") || "none"}`
        );
      }

      const familyKey = headers[familyIndex];
      const firstKey = headers[firstIndex];
      const levelKey = headers[levelIndex];
      const imported: ImportedStudent[] = [];
      const invalid: number[] = [];

      rows.forEach((row, index) => {
        const firstName = String(row[firstKey] ?? "").trim();
        const familyName = String(row[familyKey] ?? "").trim();
        const rawLevel = String(row[levelKey] ?? "").trim();

        if (!firstName || !familyName || !rawLevel) {
          invalid.push(index + 2);
          return;
        }

        const levelText = rawLevel.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const noorani = config.levels.find((level) => level.id === "noorani" || normalizeHeader(level.name) === "noorani");
        const hifz = config.levels.find((level) => normalizeHeader(level.name) === "hifz" || level.id.includes("hifz"));
        const madani = config.levels.find((level) => normalizeHeader(level.name) === "madaninesab" || level.id === "madani_nesab");

        const hasHifz = /(^|[^a-z])hifz([^a-z]|$)/i.test(levelText);
        const hasMadani = /madani|nesab/i.test(levelText);

        if (hasHifz && hasMadani) {
          if (hifz) imported.push({ firstName, familyName, level: hifz.id });
          if (madani) imported.push({ firstName, familyName, level: madani.id });
          if (!hifz || !madani) invalid.push(index + 2);
          return;
        }

        if (hasHifz && hifz) {
          imported.push({ firstName, familyName, level: hifz.id });
          return;
        }

        if (hasMadani && madani) {
          imported.push({ firstName, familyName, level: madani.id });
          return;
        }

        const numericMatch = rawLevel.match(/\d+/);
        if (numericMatch && noorani) {
          const levelNumber = Number(numericMatch[0]);
          const matchingSubLevel = noorani.subLevels?.find((subLevel) => {
            const subNumber = subLevel.name.match(/\d+/)?.[0] || subLevel.id.match(/\d+/)?.[0];
            return subNumber ? Number(subNumber) === levelNumber : false;
          });
          imported.push({
            firstName,
            familyName,
            level: noorani.id,
            subLevel: matchingSubLevel?.id,
          });
          if (!matchingSubLevel) invalid.push(index + 2);
          return;
        }

        invalid.push(index + 2);
      });

      setPreview(imported);
      setInvalidRows(invalid);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The file could not be imported.");
    }
  };

  const levelName = (levelId: string, subLevelId?: string) => {
    const level = config.levels.find((item) => item.id === levelId);
    if (!level) return levelId;
    if (!subLevelId) return level.name;
    return `${level.name} — ${level.subLevels?.find((subLevel) => subLevel.id === subLevelId)?.name || subLevelId}`;
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-lg border border-gray-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Import Student Names and Levels</h3>
            <p className="mt-1 text-xs text-gray-500">CSV, XLS or XLSX · columns are identified by name</p>
          </div>
          <button onClick={close} className="rounded p-1 text-gray-500 hover:bg-gray-100" aria-label="Close import">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-6">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-blue-300 bg-blue-50 px-4 py-6 text-sm font-medium text-blue-700 hover:bg-blue-100">
            <Upload size={18} />
            {fileName ? `Replace file: ${fileName}` : "Choose CSV or Excel file"}
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.txt,.xls,.xlsx"
              onChange={handleFile}
              className="hidden"
            />
          </label>

          {error && (
            <div className="flex gap-2 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {preview.length > 0 && (
            <>
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-gray-800">
                  {preview.length} student record{preview.length === 1 ? "" : "s"} ready to add
                </p>
                {invalidRows.length > 0 && (
                  <span className="text-xs font-medium text-amber-700">{invalidRows.length} row(s) skipped</span>
                )}
              </div>

              {invalidRows.length > 0 && (
                <p className="text-xs text-amber-700">Skipped spreadsheet rows: {invalidRows.join(", ")}</p>
              )}

              <div className="max-h-72 overflow-auto rounded border">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-gray-50 text-gray-600">
                    <tr>
                      <th className="p-3">Student</th>
                      <th className="p-3">Level</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {preview.map((student, index) => (
                      <tr key={`${student.firstName}-${student.familyName}-${student.level}-${index}`}>
                        <td className="p-3 font-medium">{student.firstName} {student.familyName}</td>
                        <td className="p-3">{levelName(student.level, student.subLevel)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t px-6 py-4">
          <button onClick={close} className="rounded border px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
          <button
            disabled={preview.length === 0}
            onClick={() => {
              onImport(preview);
              close();
            }}
            className="flex items-center gap-1.5 rounded bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Check size={16} /> Add {preview.length || ""} Student{preview.length === 1 ? "" : "s"}
          </button>
        </div>
      </div>
    </div>
  );
}
