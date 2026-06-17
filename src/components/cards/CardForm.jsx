import React, { useState, useRef } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Image, Volume2, X, Loader2, AlertCircle, Eye, Edit3 } from 'lucide-react';
import MarkdownContent from '@/components/MarkdownContent';
import { cn } from '@/lib/utils';

/**
 * Converts a selected file into a local object URL for this session.
 * Replace with a real upload endpoint if you need persistence across devices.
 */
function fileToObjectUrl(file) {
  return Promise.resolve(URL.createObjectURL(file));
}

/**
 * Normalise a front-side string for duplicate comparison:
 * lowercase + collapse whitespace + trim.
 */
function normaliseFront(str) {
  return str.toLowerCase().trim().replace(/\s+/g, ' ');
}

export default function CardForm({
  onSubmit,
  onCancel,
  initialData,
  isLoading,
  /** All existing cards in this deck — used for duplicate detection */
  existingCards = [],
}) {
  const [form, setForm] = useState({
    front_text: initialData?.front_text || '',
    back_text: initialData?.back_text || '',
    hint: initialData?.hint || '',
    front_image_url: initialData?.front_image_url || '',
    back_image_url: initialData?.back_image_url || '',
    audio_url: initialData?.audio_url || '',
  });
  const [uploading, setUploading] = useState({});
  const [errors, setErrors] = useState({});
  const [backPreview, setBackPreview] = useState(false);

  const frontImgRef = useRef(null);
  const backImgRef = useRef(null);
  const audioRef = useRef(null);

  const handleUpload = async (file, field) => {
    setUploading((prev) => ({ ...prev, [field]: true }));
    const url = await fileToObjectUrl(file);
    setForm((prev) => ({ ...prev, [field]: url }));
    setUploading((prev) => ({ ...prev, [field]: false }));
  };

  const validate = () => {
    const newErrors = {};

    if (!form.front_text.trim()) {
      newErrors.front_text = 'Front side is required.';
    } else {
      // Duplicate detection — case-insensitive, whitespace-normalised
      const normNew = normaliseFront(form.front_text);
      const duplicate = existingCards.find(
        (c) =>
          // Skip the card being edited
          c.id !== initialData?.id &&
          normaliseFront(c.front_text) === normNew
      );
      if (duplicate) {
        newErrors.front_text =
          'A card with this front side already exists in this deck. Front sides must be unique.';
      }
    }

    if (!form.back_text.trim()) {
      newErrors.back_text = 'Back side is required.';
    }

    return newErrors;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const newErrors = validate();
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    setErrors({});
    onSubmit(form);
  };

  const clearError = (field) => {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* ── Front Side ── */}
        <div className="space-y-3 p-4 bg-muted/50 rounded-xl">
          <Label className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
            Front Side
          </Label>
          <Textarea
            placeholder="Question or term..."
            value={form.front_text}
            onChange={(e) => {
              setForm({ ...form, front_text: e.target.value });
              clearError('front_text');
            }}
            className={cn(
              'resize-none bg-background',
              errors.front_text && 'border-destructive focus-visible:ring-destructive'
            )}
            rows={3}
          />
          {errors.front_text && (
            <p className="flex items-start gap-1.5 text-xs text-destructive">
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              {errors.front_text}
            </p>
          )}

          {/* Front image */}
          {form.front_image_url ? (
            <div className="relative group">
              <img src={form.front_image_url} alt="Front" className="w-full h-32 object-cover rounded-lg" />
              <button
                type="button"
                onClick={() => setForm({ ...form, front_image_url: '' })}
                className="absolute top-2 right-2 p-1 bg-destructive text-destructive-foreground rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <>
              <input
                ref={frontImgRef} type="file" accept="image/*" className="hidden"
                onChange={(e) => e.target.files[0] && handleUpload(e.target.files[0], 'front_image_url')}
              />
              <Button
                type="button" variant="outline" size="sm"
                onClick={() => frontImgRef.current?.click()}
                disabled={uploading.front_image_url}
              >
                {uploading.front_image_url
                  ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  : <Image className="w-4 h-4 mr-2" />}
                Add Image
              </Button>
            </>
          )}
        </div>

        {/* ── Back Side ── */}
        <div className="space-y-3 p-4 bg-muted/50 rounded-xl">
          <div className="flex items-center justify-between">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
              Back Side
            </Label>
            {/* Toggle between edit and preview */}
            <button
              type="button"
              onClick={() => setBackPreview((v) => !v)}
              className={cn(
                'flex items-center gap-1 text-xs px-2 py-0.5 rounded-md transition-colors',
                backPreview
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              )}
              title={backPreview ? 'Switch to edit mode' : 'Preview Markdown'}
            >
              {backPreview
                ? <><Edit3 className="w-3 h-3" /> Edit</>
                : <><Eye className="w-3 h-3" /> Preview</>}
            </button>
          </div>

          {backPreview ? (
            /* Markdown preview */
            <div className="min-h-[76px] p-2 rounded-lg bg-background border border-input overflow-auto">
              {form.back_text.trim() ? (
                <MarkdownContent content={form.back_text} className="text-sm" />
              ) : (
                <p className="text-muted-foreground text-sm italic">Nothing to preview yet…</p>
              )}
            </div>
          ) : (
            /* Raw textarea */
            <Textarea
              placeholder={`Answer or definition…\n\nSupports Markdown:\n**bold**, _italic_, \`code\`\n- bullet lists\n1. numbered lists\n> blockquotes`}
              value={form.back_text}
              onChange={(e) => {
                setForm({ ...form, back_text: e.target.value });
                clearError('back_text');
              }}
              className={cn(
                'resize-y bg-background font-mono text-sm',
                errors.back_text && 'border-destructive focus-visible:ring-destructive'
              )}
              rows={5}
            />
          )}

          {errors.back_text && (
            <p className="flex items-start gap-1.5 text-xs text-destructive">
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              {errors.back_text}
            </p>
          )}

          {/* Back image */}
          {form.back_image_url ? (
            <div className="relative group">
              <img src={form.back_image_url} alt="Back" className="w-full h-32 object-cover rounded-lg" />
              <button
                type="button"
                onClick={() => setForm({ ...form, back_image_url: '' })}
                className="absolute top-2 right-2 p-1 bg-destructive text-destructive-foreground rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <>
              <input
                ref={backImgRef} type="file" accept="image/*" className="hidden"
                onChange={(e) => e.target.files[0] && handleUpload(e.target.files[0], 'back_image_url')}
              />
              <Button
                type="button" variant="outline" size="sm"
                onClick={() => backImgRef.current?.click()}
                disabled={uploading.back_image_url}
              >
                {uploading.back_image_url
                  ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  : <Image className="w-4 h-4 mr-2" />}
                Add Image
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Hint */}
      <div className="space-y-2">
        <Label htmlFor="hint" className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
          Hint (optional)
        </Label>
        <Input
          id="hint"
          placeholder="A nudge shown on the front before flipping…"
          value={form.hint}
          onChange={(e) => setForm({ ...form, hint: e.target.value })}
        />
      </div>

      {/* Audio */}
      <div className="space-y-2">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
          Audio (optional)
        </Label>
        {form.audio_url ? (
          <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
            <audio controls src={form.audio_url} className="flex-1 h-8" />
            <button
              type="button"
              onClick={() => setForm({ ...form, audio_url: '' })}
              className="p-1 text-destructive hover:bg-destructive/10 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <>
            <input
              ref={audioRef} type="file" accept="audio/*" className="hidden"
              onChange={(e) => e.target.files[0] && handleUpload(e.target.files[0], 'audio_url')}
            />
            <Button
              type="button" variant="outline" size="sm"
              onClick={() => audioRef.current?.click()}
              disabled={uploading.audio_url}
            >
              {uploading.audio_url
                ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                : <Volume2 className="w-4 h-4 mr-2" />}
              Add Audio
            </Button>
          </>
        )}
      </div>

      <div className="flex gap-3 justify-end">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          disabled={isLoading || !form.front_text.trim() || !form.back_text.trim()}
        >
          {isLoading ? 'Saving…' : initialData ? 'Update Card' : 'Add Card'}
        </Button>
      </div>
    </form>
  );
}
