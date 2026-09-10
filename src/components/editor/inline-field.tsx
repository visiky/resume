import { useRef, useState, type KeyboardEvent } from 'react';
import { fieldText, safeHref } from '@/lib/resume-model';

type Props = {
  value: unknown;
  label: string;
  editing?: boolean;
  multiline?: boolean;
  minRows?: number;
  className?: string;
  linkKind?: string;
  onChange: (value: string) => void;
};

export function InlineField({ value, label, editing, multiline, minRows = 3, className = '', linkKind, onChange }: Props) {
  const text = fieldText(value);
  const [active, setActive] = useState(false);
  const [draft, setDraft] = useState(text);
  const done = useRef(false);
  const initial = useRef(text);
  const trigger = useRef<HTMLButtonElement>(null);
  const finish = (cancel = false) => {
    if (done.current) return;
    done.current = true;
    if (!cancel && draft !== text) onChange(draft);
    setActive(false);
  };
  const keyboard = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape' || (!multiline && event.key === 'Enter')) {
      event.preventDefault();
      event.stopPropagation();
      finish(event.key === 'Escape');
      requestAnimationFrame(() => trigger.current?.focus());
    }
  };
  const printField = (value: string) => {
    if (!value.trim()) return null;
    const href = linkKind ? safeHref(value, linkKind) : undefined;
    const printClass = `print-only resume-field ${className}`;
    return href
      ? <a className={printClass} href={href} target={linkKind === 'url' ? '_blank' : undefined} rel="noreferrer">{value}</a>
      : <span className={printClass}>{value}</span>;
  };
  if (!editing) {
    if (!text.trim()) return null;
    const href = linkKind ? safeHref(text, linkKind) : undefined;
    return href ? <a className={`resume-field ${className}`} href={href} target={linkKind === 'url' ? '_blank' : undefined} rel="noreferrer">{text}</a>
      : <span className={`resume-field ${className}`}>{text}</span>;
  }
  if (active) {
    const props = {
      'aria-label': label, value: draft, autoFocus: true,
      onFocus: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => e.target.select(),
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value),
      onBlur: () => finish(), onKeyDown: keyboard,
      className: `inline-input ${className}`,
    };
    return <span className={`inline-active ${className}`}>
      {multiline ? <textarea {...props} rows={Math.min(14, Math.max(minRows, draft.split('\n').length))} /> : <input {...props} />}
      {printField(draft)}
    </span>;
  }
  return <>
    <button ref={trigger} type="button" className={`inline-field resume-field ${className} ${text.trim() ? '' : 'is-empty'}`}
      aria-label={`编辑${label}`} onClick={() => {
        done.current = false;
        initial.current = text;
        setDraft(text);
        setActive(true);
      }}>
      {text.trim() ? text : label}
    </button>
    {printField(text)}
  </>;
}
