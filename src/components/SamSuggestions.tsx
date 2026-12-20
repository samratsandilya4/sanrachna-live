import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { SamLogo } from './SamLogo';

interface SamSuggestionsProps {
  variant: 'public' | 'submit' | 'studio';
  selectedCategory?: string;
  role?: string;
  pendingCount?: number;
  activeTab?: string;
  className?: string;
}

export function triggerSamPrompt(prompt: string) {
  window.dispatchEvent(new CustomEvent('sam-ask-prompt', { detail: { prompt } }));
}

export const SamSuggestions = React.memo(function SamSuggestions({
  variant,
  selectedCategory,
  role,
  pendingCount = 0,
  activeTab,
  className = '',
}: SamSuggestionsProps) {
  const [dismissed, setDismissed] = useState(false);

  const suggestions = useMemo(() => {
    if (variant === 'public') {
      return [
        {
          label: "Need an idea for 'The Zero'?",
          prompt: "Suggest 4 creative article, poetry, or artwork ideas around Edition I's theme 'The Zero (शून्य)'.",
        },
        {
          label: 'Check submission rules',
          prompt: 'Summarize the key Sanrachna submission guidelines, word counts, and accepted file formats.',
        },
        {
          label: 'Help me pick a category',
          prompt: 'Which Sanrachna submission category fits my piece best?',
        },
      ];
    }

    if (variant === 'submit') {
      const cat = (selectedCategory || '').toLowerCase();
      const isVisual = /(photo|art|design|calligraphy|sketch|visual)/i.test(cat);
      return [
        isVisual
          ? {
              label: 'Fix photo size/format',
              prompt: `I am submitting under "${selectedCategory}". What image dimensions, format, and file size tips should I follow?`,
            }
          : {
              label: 'Check my article word count & flow',
              prompt: `I am submitting under "${selectedCategory || 'Literary'}". What is the ideal word count and structure?`,
            },
        {
          label: 'Suggest a better title',
          prompt: `Suggest 5 strong Sanrachna magazine titles for a "${selectedCategory || 'The Zero'}" entry.`,
        },
        {
          label: 'Upload troubleshooting',
          prompt: 'My file upload is failing or slow on the submit page. How can I fix it quickly?',
        },
      ];
    }

    // Studio variant
    const normRole = (role || '').toLowerCase();
    const items: Array<{ label: string; prompt: string }> = [];
    if (pendingCount > 0) {
      items.push({
        label: `${pendingCount} pending submissions need review — ask SAM to prioritize`,
        prompt: `We currently have ${pendingCount} pending submissions in Studio (tab: ${activeTab || 'submissions'}). Suggest a crisp prioritization checklist for our ${role || 'editorial'} desk.`,
      });
    }
    items.push({
      label: "Summarize today's editorial progress",
      prompt: `Give me a quick action plan for today's editorial progress on the ${activeTab || 'submissions'} tab as ${role || 'editor'}.`,
    });
    if (normRole === 'design' || normRole === 'pr') {
      items.push({
        label: 'Generate Instagram copy for latest accepted work',
        prompt: 'Write 2 engaging Instagram announcement captions for our latest accepted Sanrachna Edition I ("The Zero") submission.',
      });
    } else {
      items.push({
        label: 'Draft a polite revision note',
        prompt: 'Draft a polite, encouraging Needs Revision note asking a contributor to tighten their intro and fix formatting.',
      });
    }
    return items;
  }, [variant, selectedCategory, role, pendingCount, activeTab]);

  if (dismissed || suggestions.length === 0) return null;

  return (
    <div
      className={`flex items-center justify-between gap-2 text-xs ${
        variant === 'studio'
          ? 'bg-transparent border-0 px-0 py-0.5'
          : 'flex-wrap px-3 py-2 rounded-xl bg-[#FAF5EB] border border-[#E2D4BE]'
      } ${className}`}
    >
      <div className={`flex items-center gap-1.5 min-w-0 ${variant === 'studio' ? 'flex-nowrap overflow-x-auto' : 'flex-wrap'}`}>
        <span className={`inline-flex items-center gap-1.5 text-[10.5px] font-bold shrink-0 mr-0.5 ${variant === 'studio' ? 'text-[var(--sx-muted)] uppercase tracking-wider' : 'text-[#5C0F1B]'}`}>
          <SamLogo size={16} variant="maroon" />
          SAM Tips:
        </span>
        {suggestions.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => triggerSamPrompt(item.prompt)}
            className={`rounded-full font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${variant === 'studio' ? 'px-2.5 py-0.5 text-[10.5px] bg-transparent border border-[var(--sx-border)] text-[var(--sx-text)] hover:border-[var(--sx-accent)] hover:text-[var(--sx-accent)]' : 'px-2.5 py-1 text-[11px] bg-white border border-[#DECBB0] text-[#5C0F1B] hover:border-[#C8A24A] hover:bg-[#FFFDF9]'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss SAM suggestions"
        className="appearance-none bg-transparent border-0 p-1 rounded-md text-[#7A5E4D] hover:text-[#5C0F1B] hover:bg-black/5 inline-flex items-center justify-center shrink-0 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
});

export default SamSuggestions;
