import React from 'react';
import { Keyboard, X } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: 'J', desc: 'Select next submission' },
  { key: 'K', desc: 'Select previous submission' },
  { key: '/', desc: 'Focus submission search box' },
  { key: 'Esc', desc: 'Close active modal / drawer' },
  { key: '?', desc: 'Open this keyboard shortcuts sheet' },
];

export const KeyboardShortcutsModal = React.memo(function KeyboardShortcutsModal({
  open,
  onClose,
}: KeyboardShortcutsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[9200] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Studio Keyboard Shortcuts"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-[#FFFDF9] border border-[#DECBB0] shadow-2xl p-5 space-y-4 text-[#241715]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E6DAC6] pb-3">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[#5C0F1B]" />
            <h3 className="text-sm font-bold text-[#5C0F1B]">Studio Keyboard Shortcuts</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-[#7A5E4D] hover:text-[#5C0F1B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          {SHORTCUTS.map((s) => (
            <div
              key={s.key}
              className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAF5EB] border border-[#E6DAC6] text-xs"
            >
              <span className="text-[#4A372F] font-medium">{s.desc}</span>
              <kbd className="px-2 py-0.5 rounded bg-white border border-[#DECBB0] font-mono font-bold text-[#5C0F1B]">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});

export default KeyboardShortcutsModal;
