import React, { useState } from 'react';
import { Instagram, LayoutTemplate } from 'lucide-react';
import type { SubmissionRow } from '../types';
import { SamLogo } from '../../components/SamLogo';
import { MagazinePageComposer } from './MagazinePageComposer';
import { SocialMediaKit } from './SocialMediaKit';

interface CreativeStudioWorkspaceProps {
  submissions: SubmissionRow[];
  initialRefId?: string | null;
  initialSubTab?: 'page' | 'social';
  isBlindViewer?: boolean;
  canSave?: boolean;
  onNotify: (kind: 'success' | 'error' | 'info', message: string) => void;
}

export const CreativeStudioWorkspace = React.memo(function CreativeStudioWorkspace({
  submissions,
  initialRefId,
  initialSubTab = 'page',
  isBlindViewer = false,
  canSave = true,
  onNotify,
}: CreativeStudioWorkspaceProps) {
  const [subTab, setSubTab] = useState<'page' | 'social'>(initialSubTab);

  return (
    <div className="flex flex-col h-full bg-[#F5EFE4] overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-[#FFFDF9] border-b border-[#E2D4BE]">
        <div className="flex items-center gap-2.5">
          <SamLogo size={24} variant="maroon" />
          <div>
            <div className="text-sm font-bold text-[#5C0F1B]">SAM Creative Studio</div>
            <div className="text-[11px] text-[#7A5E4D]">
              Locked Print Page Composer &amp; Instagram Social Kit
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('page')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
              subTab === 'page'
                ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                : 'bg-white text-[#5C0F1B] border-[#DECBB0] hover:bg-[#FAF5EB]'
            }`}
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            Magazine Page Composer
          </button>
          <button
            type="button"
            onClick={() => setSubTab('social')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
              subTab === 'social'
                ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                : 'bg-white text-[#5C0F1B] border-[#DECBB0] hover:bg-[#FAF5EB]'
            }`}
          >
            <Instagram className="w-3.5 h-3.5" />
            Instagram &amp; Social Kit
          </button>
        </div>
      </div>

      {subTab === 'page' ? (
        <MagazinePageComposer
          submissions={submissions}
          initialRefId={initialRefId}
          isBlindViewer={isBlindViewer}
          canSave={canSave}
          onNotify={onNotify}
        />
      ) : (
        <SocialMediaKit
          submissions={submissions}
          initialRefId={initialRefId}
          isBlindViewer={isBlindViewer}
          onNotify={onNotify}
        />
      )}
    </div>
  );
});

export default CreativeStudioWorkspace;
