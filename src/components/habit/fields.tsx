"use client";

import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { cn } from "@/lib/cn";

const CONTROL_CLASSES =
  "w-full rounded-lg border border-border bg-surface px-md py-sm text-text-primary outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:opacity-50";

export interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}

/** Label + optional hint wrapper shared by every form control (consistent spacing/tokens). */
export function Field({ label, htmlFor, hint, required, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-xs">
      <label htmlFor={htmlFor} className="text-sm font-bold text-text-primary">
        {label}
        {required && <span className="text-danger"> *</span>}
      </label>
      {children}
      {hint && <span className="text-xs text-text-secondary">{hint}</span>}
    </div>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(CONTROL_CLASSES, className)} {...rest} />;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  children: ReactNode;
}

export function Select({ className, children, ...rest }: SelectProps) {
  return (
    <select className={cn(CONTROL_CLASSES, className)} {...rest}>
      {children}
    </select>
  );
}

/** Generates a stable id for label/control association. */
export function useFieldId(prefix: string): string {
  const id = useId();
  return `${prefix}-${id}`;
}
