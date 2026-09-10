import { useEffect, useId, useState } from 'react';
import { fieldText, parseRange } from '@/lib/resume-model';
import { optimizeAvatar } from '@/lib/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { ImagePlus, X } from 'lucide-react';
import type { FieldSchema } from '@/data/modules';

type Props = {
  field: FieldSchema;
  value: unknown;
  onChange: (value: unknown) => void;
};

function RangeInput({ id, value, onChange }: { id: string; value: unknown; onChange: (value: unknown) => void }) {
  const text = fieldText(value);
  const [draft, setDraft] = useState(text);
  useEffect(() => setDraft(text), [text]);
  return <Input id={id} value={draft} placeholder="2020.01 ~ 至今" onChange={e => setDraft(e.target.value)}
    onBlur={() => { if (draft !== text) onChange(parseRange(draft)); }}
    onKeyDown={e => { if (e.nativeEvent.isComposing) return; if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setDraft(text); } }} />;
}

export function Field({ field, value, onChange }: Props) {
  const [imageError, setImageError] = useState<string | null>(null);
  const id = useId();
  const isRange = field.attributeId === 'edu_time' || field.attributeId === 'work_time';

  const onImageSelect = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setImageError('请选择图片文件');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setImageError('请选择小于 2 MB 的图片');
      return;
    }

    try {
      const avatar = await optimizeAvatar(file);
      setImageError(null);
      onChange(avatar);
    } catch {
      setImageError('头像压缩失败，请选择另一张图片');
    }
  };

  return (
    <div className="space-y-1.5">
      {field.displayName && field.type !== 'checkbox' && (
        <Label htmlFor={id}>{field.displayName}</Label>
      )}
      {field.type === 'textarea' && (
        <Textarea
          id={id}
          value={String(value ?? '')}
          placeholder={field.placeholder}
          onChange={e => onChange(e.target.value)}
        />
      )}
      {field.type === 'image' && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => document.getElementById(`${id}-file`)?.click()}
            >
              <ImagePlus className="size-4" />
              选择本地图片
            </Button>
            {!!value && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="清除头像"
                title="清除头像"
                onClick={() => {
                  setImageError(null);
                  onChange('');
                }}
              >
                <X className="size-4" />
              </Button>
            )}
            <input
              id={`${id}-file`}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={event => {
                void onImageSelect(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </div>
          <p className="text-xs text-muted-foreground">本地图片会自动压缩，减少简历文件体积。</p>
          <Input
            id={id}
            value={String(value ?? '')}
            placeholder={field.placeholder}
            onChange={event => {
              setImageError(null);
              onChange(event.target.value);
            }}
          />
          {!!value && (
            <img
              src={String(value)}
              alt="头像预览"
              className="size-16 rounded-md border object-cover"
            />
          )}
          {imageError && (
            <p className="text-xs text-destructive">{imageError}</p>
          )}
        </div>
      )}
      {field.type === 'input' && isRange && <RangeInput id={id} value={value} onChange={onChange} />}
      {field.type === 'input' && !isRange && (
        <Input
          id={id}
          value={String(value ?? field.defaultValue ?? '')}
          required={field.required}
          placeholder={
            field.placeholder ?? (isRange ? '2020.01 - 2022.06 或 至今' : undefined)
          }
          onChange={e =>
            onChange(e.target.value)
          }
        />
      )}
      {field.type === 'select' && (
        <select
          id={id}
          className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          value={String(value ?? field.options?.[0]?.value ?? '')}
          onChange={e => onChange(e.target.value)}
        >
          {field.options?.map(opt => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      )}
      {field.type === 'checkbox' && (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={Boolean(value)}
            onCheckedChange={checked => onChange(checked === true)}
          />
          {field.displayName}
        </label>
      )}
      {field.type === 'number' && (
        <div className="flex items-center gap-3">
          <Slider
            min={field.min ?? 0}
            max={field.max ?? 100}
            step={field.step ?? 1}
            value={[Number(value ?? 0)]}
            thumbAriaLabel={`${field.displayName ?? '技能'}滑块`}
            thumbAriaValueText={`${Number(value ?? 0)}%`}
            onValueChange={vals => onChange(vals[0])}
          />
          <span className="w-10 text-right text-xs text-muted-foreground">
            {Number(value ?? 0)}%
          </span>
        </div>
      )}
    </div>
  );
}
