"use client";

import React from "react";

export interface CustomFieldDef {
  id: number;
  label: string;
  field_key: string;
  field_type: "text" | "number" | "boolean";
  is_required: boolean;
  is_active: boolean;
}

export function CustomFieldsInput({
  fields,
  values,
  onChange,
}: {
  fields: CustomFieldDef[];
  values: Record<string, string>;
  onChange: (key: string, val: string) => void;
}) {
  const active = fields.filter((f) => f.is_active);
  if (active.length === 0) return null;

  return (
    <div className="space-y-3 pt-1">
      {active.map((f) => {
        const val = values[f.field_key] ?? "";
        return (
          <div key={f.id}>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {f.label} {f.is_required && <span className="text-red-400">*</span>}
            </label>

            {f.field_type === "boolean" ? (
              <div className="grid grid-cols-2 gap-2">
                {["Yes", "No"].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => onChange(f.field_key, opt)}
                    className={`py-2.5 rounded-xl border text-xs font-bold transition-colors ${
                      val === opt
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                        : "border-slate-700 bg-black text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            ) : (
              <input
                type={f.field_type === "number" ? "number" : "text"}
                inputMode={f.field_type === "number" ? "decimal" : "text"}
                step="any"
                required={f.is_required}
                value={val}
                onChange={(e) => onChange(f.field_key, e.target.value)}
                placeholder={`Enter ${f.label.toLowerCase()}...`}
                className="w-full px-4 py-3 rounded-xl bg-black border border-slate-700 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
