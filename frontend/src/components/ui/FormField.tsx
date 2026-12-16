import {
  forwardRef,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
} from "react";

interface BaseFieldProps {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
}

type FormInputProps = BaseFieldProps & InputHTMLAttributes<HTMLInputElement>;

export const FormInput = forwardRef<HTMLInputElement, FormInputProps>(
  function FormInput(
    { id, label, required, error, className = "", ...props },
    ref,
  ) {
    return (
      <div>
        <label
          htmlFor={id}
          className="block text-xs font-semibold text-text-main"
        >
          {label}{" "}
          {required && <span className="text-brand-orange">*</span>}
        </label>
        <input
          ref={ref}
          id={id}
          aria-invalid={Boolean(error)}
          className={`mt-1.5 w-full rounded-lg border bg-surface-white px-3 py-2 text-sm text-text-main placeholder:text-text-muted transition-colors duration-150 focus:outline-none focus:ring-2 ${
            error
              ? "border-status-error focus:border-status-error focus:ring-status-error/20"
              : "border-border-subtle focus:border-brand-orange focus:ring-brand-orange/20"
          } ${className}`}
          {...props}
        />
        {error && (
          <p className="mt-1 text-xs font-medium text-status-error">{error}</p>
        )}
      </div>
    );
  },
);

export interface SelectOption {
  value: string;
  label: string;
}

type SelectInputProps = BaseFieldProps &
  SelectHTMLAttributes<HTMLSelectElement> & {
    options: SelectOption[];
  };

export function SelectInput({
  id,
  label,
  required,
  error,
  options,
  className = "",
  ...props
}: SelectInputProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-text-main"
      >
        {label}{" "}
        {required && <span className="text-brand-orange">*</span>}
      </label>
      <select
        id={id}
        aria-invalid={Boolean(error)}
        className={`mt-1.5 w-full rounded-lg border bg-surface-white px-3 py-2 text-sm text-text-main transition-colors duration-150 focus:outline-none focus:ring-2 ${
          error
            ? "border-status-error focus:border-status-error focus:ring-status-error/20"
            : "border-border-subtle focus:border-brand-cyan focus:ring-brand-cyan/25"
        } ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && (
        <p className="mt-1 text-xs font-medium text-status-error">{error}</p>
      )}
    </div>
  );
}
