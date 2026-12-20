import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronUp, Shuffle } from 'lucide-react';
import { SamLogo } from './SamLogo';
import { triggerSamPrompt } from './SamSuggestions';

type PromptCategory = 'Articles' | 'Poetry' | 'Photography' | 'Artwork';

interface ThemePrompt {
  category: PromptCategory;
  submissionType: string;
  title: string;
  prompt: string;
}

const PROMPT_BANK: ThemePrompt[] = [
  // Articles (6)
  {
    category: 'Articles',
    submissionType: 'Literary & Essays',
    title: 'The Day Everything Reset to Zero',
    prompt:
      'Write a personal reflection on a semester, exam, or failure at GEC Godda that stripped away expectations and let you rebuild from scratch.',
  },
  {
    category: 'Articles',
    submissionType: 'Technical & Innovation',
    title: 'Zero-Cost Engineering from Hostel Rooms',
    prompt:
      'Explore how frugal campus ingenuity and open-source tools turn empty budgets into real working prototypes.',
  },
  {
    category: 'Articles',
    submissionType: 'Literary & Essays',
    title: 'Aryabhata to Algorithms: Why Shunya Matters',
    prompt:
      'Trace how the ancient Indian invention of Zero silently powers modern binary code, AI weights, and digital civilization.',
  },
  {
    category: 'Articles',
    submissionType: 'Literary & Essays',
    title: 'Silence Between Two Bells',
    prompt:
      'Capture the unspoken campus life between morning lectures and late-night mess chai — the "zero hour" where friendships form.',
  },
  {
    category: 'Articles',
    submissionType: 'Technical & Innovation',
    title: 'Net-Zero Campus: Can Godda Lead?',
    prompt:
      'Propose practical solar, rainwater, and zero-waste engineering ideas tailored specifically for our GEC Godda campus.',
  },
  {
    category: 'Articles',
    submissionType: 'Literary & Essays',
    title: 'The Blank Page Before First Year',
    prompt:
      'A letter to your first-year self stepping onto campus with zero seniors known, zero roadmap, and infinite curiosity.',
  },

  // Poetry (6)
  {
    category: 'Poetry',
    submissionType: 'Poetry & Shayari',
    title: 'शून्य से अनंत (Hindi Kavita)',
    prompt:
      'लिखें एक कविता कि कैसे एक खाली स्लेट या शून्य बिंदु ही हर नए सृजन की पहली धड़कन बनता है।',
  },
  {
    category: 'Poetry',
    submissionType: 'Poetry & Shayari',
    title: 'आख़िरी बेंच और पहली सुबह (Shayari)',
    prompt:
      'हॉस्टल की छत, चाय की प्याली और शून्य से शुरू हुए सफर पर कुछ ग़ज़ल या शायरी के अशआर।',
  },
  {
    category: 'Poetry',
    submissionType: 'Poetry & Shayari',
    title: 'Nothing Left to Lose',
    prompt:
      'An English free-verse poem on the quiet freedom of hitting zero expectations and discovering your authentic voice.',
  },
  {
    category: 'Poetry',
    submissionType: 'Poetry & Shayari',
    title: 'जब घड़ी की सुई शून्य पर मिले',
    prompt:
      'रात के बारह बजे लाइब्रेरी या हॉस्टल की खामोशी में मन के भीतर गूंजते विचारों पर एक हिंदी कविता।',
  },
  {
    category: 'Poetry',
    submissionType: 'Poetry & Shayari',
    title: 'The Circle Without Corners',
    prompt:
      'Compose a rhythmic poem celebrating the circle of zero — unity, wholeness, and cycles of seasons in Santhal Pargana.',
  },
  {
    category: 'Poetry',
    submissionType: 'Poetry & Shayari',
    title: 'बिना आवाज़ के शब्द',
    prompt:
      'उन अनकहे एहसासों पर चार-छह छंद जो किसी की खामोशी (शून्य) में छिपे रहते हैं।',
  },

  // Photography (6)
  {
    category: 'Photography',
    submissionType: 'Photography & Visual Stories',
    title: 'Negative Space on Campus',
    prompt:
      'Frame a minimalist photograph where 70% of the frame is clean sky, shadow, or empty corridor, highlighting one lone subject.',
  },
  {
    category: 'Photography',
    submissionType: 'Photography & Visual Stories',
    title: 'Zero Hour: 5:30 AM in Godda',
    prompt:
      'Capture the misty stillness of campus gates, playgrounds, or hills before the first student wakes up.',
  },
  {
    category: 'Photography',
    submissionType: 'Photography & Visual Stories',
    title: 'Circles in Everyday Life',
    prompt:
      'Hunt for natural or architectural "Zeros" — bicycle wheels, tea cups, shadows, arches, or ripples in rainwater.',
  },
  {
    category: 'Photography',
    submissionType: 'Photography & Visual Stories',
    title: 'The Quiet Desk After Exams',
    prompt:
      'Tell a visual story of an empty classroom, a lone pen, or chalk dust after the exam hall clears.',
  },
  {
    category: 'Photography',
    submissionType: 'Photography & Visual Stories',
    title: 'Monochrome Stillness',
    prompt:
      'Strip away all color (zero saturation) and submit a high-contrast black-and-white portrait or campus geometry shot.',
  },
  {
    category: 'Photography',
    submissionType: 'Photography & Visual Stories',
    title: 'Light Emerging from Dark',
    prompt:
      'A dramatic low-key night photograph where a single hostel lamp or phone screen cuts through complete darkness.',
  },

  // Artwork (6)
  {
    category: 'Artwork',
    submissionType: 'Artwork & Calligraphy',
    title: 'Sacred Geometry of Shunya',
    prompt:
      'Create an ink mandala, stippling piece, or geometric illustration radiating outward from a single central circle.',
  },
  {
    category: 'Artwork',
    submissionType: 'Artwork & Calligraphy',
    title: 'Devanagari Calligraphy: "शून्य"',
    prompt:
      'Hand-letter "शून्य" or "संरचना" using traditional reed-pen, brush-pen, or textured gold-on-ivory aesthetics.',
  },
  {
    category: 'Artwork',
    submissionType: 'Artwork & Calligraphy',
    title: 'From Blank Canvas to Cosmos',
    prompt:
      'A surrealist painting or digital artwork showing stars, circuits, and books unfolding out of an empty white void.',
  },
  {
    category: 'Artwork',
    submissionType: 'Artwork & Calligraphy',
    title: 'Charcoal Silence',
    prompt:
      'A minimal charcoal or graphite sketch celebrating negative space — where what you leave unpainted speaks loudest.',
  },
  {
    category: 'Artwork',
    submissionType: 'Artwork & Calligraphy',
    title: 'Blueprint of Imagination',
    prompt:
      'Blend engineering drafting lines, compass arcs, and organic botanical vines into one cohesive cover-worthy illustration.',
  },
  {
    category: 'Artwork',
    submissionType: 'Artwork & Calligraphy',
    title: 'Santhal Heritage in Minimal Lines',
    prompt:
      'Reimagine local Jharkhand folk motifs using clean, modern single-line ("zero-break") ink artistry.',
  },
];

interface ThemePromptGeneratorProps {
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  onUsePrompt?: (submissionType: string, inspirationText: string) => void;
  className?: string;
}

export const ThemePromptGenerator = React.memo(function ThemePromptGenerator({
  collapsible = false,
  defaultCollapsed = false,
  onUsePrompt,
  className = '',
}: ThemePromptGeneratorProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(!defaultCollapsed);
  const [category, setCategory] = useState<PromptCategory>('Articles');
  const [index, setIndex] = useState(0);

  const filtered = useMemo(
    () => PROMPT_BANK.filter((p) => p.category === category),
    [category]
  );
  const current = filtered[index % filtered.length] || PROMPT_BANK[0];

  const handleShuffle = () => {
    setIndex((prev) => (prev + 1) % filtered.length);
  };

  const handleUseInSubmission = () => {
    const text = `${current.title}\n\n${current.prompt}`;
    if (onUsePrompt) {
      onUsePrompt(current.submissionType, text);
      return;
    }
    navigate(
      `/submit?category=${encodeURIComponent(current.submissionType)}&prompt=${encodeURIComponent(
        text
      )}`
    );
  };

  return (
    <div
      className={`rounded-2xl bg-[#FFFDF9] border border-[#DECBB0] shadow-sm overflow-hidden ${className}`}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#FAF5EB] border-b border-[#E6DAC6]">
        <div className="flex items-center gap-2.5">
          <SamLogo size={20} variant="maroon" />
          <div>
            <div className="text-xs sm:text-sm font-bold text-[#5C0F1B]">
              Spark an Idea — Theme: The Zero (शून्य)
            </div>
            <div className="text-[11px] text-[#7A5E4D]">
              24 curated prompts across Articles, Poetry, Photography &amp; Artwork
            </div>
          </div>
        </div>
        {collapsible && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#DECBB0] text-[11px] font-bold text-[#5C0F1B]"
          >
            {open ? (
              <>
                Hide <ChevronUp className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                Explore Prompts <ChevronDown className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        )}
      </div>

      {open && (
        <div className="p-4 space-y-3">
          {/* Category Pills */}
          <div className="flex flex-wrap gap-1.5">
            {(['Articles', 'Poetry', 'Photography', 'Artwork'] as PromptCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setIndex(0);
                }}
                className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                  category === cat
                    ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                    : 'bg-white text-[#5C0F1B] border-[#DECBB0] hover:border-[#C8A24A]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Active Prompt Card */}
          <div className="p-3.5 rounded-xl bg-[#FAF5EB]/70 border border-[#E6DAC6] space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#9A7428]">
              {current.submissionType} • Prompt {(index % filtered.length) + 1} of{' '}
              {filtered.length}
            </div>
            <div className="text-sm font-bold text-[#5C0F1B]">{current.title}</div>
            <p className="text-xs text-[#3D2B24] leading-relaxed">{current.prompt}</p>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleShuffle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DECBB0] bg-white text-xs font-bold text-[#5C0F1B] hover:bg-[#FAF5EB]"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Shuffle Prompt
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSamPrompt(
                    `Give me 3 fresh, original ${category} ideas for Sanrachna Edition I ("The Zero / शून्य") at GEC Godda.`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#C8A24A] bg-[#FAF5EB] text-xs font-bold text-[#5C0F1B] hover:bg-[#F2E7D3]"
              >
                <SamLogo size={14} variant="maroon" />
                Ask SAM for a fresh prompt
              </button>
            </div>

            <button
              type="button"
              onClick={handleUseInSubmission}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#5C0F1B] text-white text-xs font-bold hover:bg-[#470B14]"
            >
              Use in Submission
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
});

export default ThemePromptGenerator;
