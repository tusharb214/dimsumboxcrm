import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { CartOptionSelection, FranchiseProduct } from '../../../types/pos';
import { useLanguage } from '../i18n/LanguageContext';
import { localize, translateProductName } from '../i18n/productTranslations';
import { pruneSelections, usableOptionGroups, visibleSteps } from './optionSteps';

export interface OptionPickerResult {
  optionIds: number[];
  optionPath: CartOptionSelection[];
  priceDelta: number;
}

interface OptionPickerSheetProps {
  product: FranchiseProduct;
  onConfirm: (result: OptionPickerResult) => void;
  onClose: () => void;
}

// Step-by-step option picker. Bottom sheet on mobile, centered modal from `sm` up.
export const OptionPickerSheet: React.FC<OptionPickerSheetProps> = ({ product, onConfirm, onClose }) => {
  const { t, lang } = useLanguage();
  const groups = useMemo(() => usableOptionGroups(product), [product]);
  const [selections, setSelections] = useState<Record<number, number>>({});
  const [stepIndex, setStepIndex] = useState(0);

  const steps = useMemo(() => visibleSteps(groups, selections), [groups, selections]);
  const currentIndex = Math.min(stepIndex, Math.max(steps.length - 1, 0));
  const currentGroup = steps[currentIndex];
  const isLastStep = currentIndex === steps.length - 1;

  // Selected path in step order, e.g. Kurkure → Peri Peri.
  const chosen = useMemo(
    () =>
      steps
        .filter((g) => selections[g.id] !== undefined)
        .map((g) => g.options.find((o) => o.id === selections[g.id]))
        .filter((o): o is NonNullable<typeof o> => !!o),
    [steps, selections]
  );

  const priceDelta = chosen.reduce((sum, o) => sum + (o.priceDelta || 0), 0);
  const unitPrice = product.sellingPrice + priceDelta;
  const isComplete = steps.every((g) => !g.required || selections[g.id] !== undefined);
  const productName = translateProductName(product.name, lang, product.nameHi);
  const pathText = [productName, ...chosen.map((o) => localize(o.label, o.labelHi, lang))].join(' - ');

  // Close on Escape and lock background scroll while open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  if (!currentGroup) return null;

  const handleChoose = (optionId: number) => {
    const alreadySelected = selections[currentGroup.id] === optionId;
    // Tapping the selected choice of an optional step clears it.
    if (alreadySelected && !currentGroup.required) {
      const next = { ...selections };
      delete next[currentGroup.id];
      setSelections(pruneSelections(groups, next));
      return;
    }
    const next = pruneSelections(groups, { ...selections, [currentGroup.id]: optionId });
    setSelections(next);
    // Move straight to the next step when the choice leads to one.
    if (currentIndex < visibleSteps(groups, next).length - 1) setStepIndex(currentIndex + 1);
  };

  const handleNext = () => {
    if (currentGroup.required && selections[currentGroup.id] === undefined) {
      toast.error(t('options.selectRequired'));
      return;
    }
    setStepIndex(currentIndex + 1);
  };

  const handleBack = () => {
    if (currentIndex === 0) onClose();
    else setStepIndex(currentIndex - 1);
  };

  const handleConfirm = () => {
    if (!isComplete) {
      toast.error(t('options.selectRequired'));
      return;
    }
    onConfirm({
      optionIds: chosen.map((o) => o.id),
      optionPath: chosen.map((o) => ({ optionId: o.id, label: o.label, labelHi: o.labelHi })),
      priceDelta,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={productName}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col max-h-[90vh] animate-[fadeIn_0.2s_ease-out]"
      >
        {/* Header */}
        <div className="flex items-start gap-3 p-4 border-b border-slate-200">
          <div className="flex-1 min-w-0">
            <p className="text-xs text-slate-500">
              {t('options.step', { current: currentIndex + 1, total: steps.length })}
            </p>
            <h2 className="text-black font-semibold text-base break-words">{pathText}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('options.close')}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current step */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="flex items-center gap-2 mb-3">
            <h3 className="text-black font-semibold">
              {localize(currentGroup.title, currentGroup.titleHi, lang)}
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                currentGroup.required ? 'bg-[#fdece8] text-[#E3422C]' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {currentGroup.required ? t('options.required') : t('options.optional')}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {currentGroup.options.map((option) => {
              const selected = selections[currentGroup.id] === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleChoose(option.id)}
                  aria-pressed={selected}
                  className={`min-h-[56px] px-3 py-2 rounded-xl border-2 text-left transition-colors ${
                    selected
                      ? 'border-[#E3422C] bg-[#fdece8] text-[#E3422C]'
                      : 'border-slate-200 bg-white text-black hover:border-[#f3c9be]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {selected && <Check className="w-4 h-4 shrink-0" />}
                    <span className="font-medium break-words">{localize(option.label, option.labelHi, lang)}</span>
                  </span>
                  {option.priceDelta !== 0 && (
                    <span className="block text-xs mt-0.5 text-slate-500">
                      {option.priceDelta > 0 ? '+' : '-'}₹{Math.abs(option.priceDelta).toFixed(2)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="min-h-[48px] px-4 rounded-lg border border-slate-300 text-slate-700 font-medium flex items-center gap-1 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('options.back')}
          </button>
          <span className="ml-auto text-[#E3422C] font-semibold whitespace-nowrap">₹{unitPrice.toFixed(2)}</span>
          {isLastStep ? (
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!isComplete}
              className="min-h-[48px] px-4 rounded-lg font-semibold bg-[#E3422C] text-white hover:bg-[#c93a24] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {t('options.confirm')}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[48px] px-4 rounded-lg font-semibold bg-[#E3422C] text-white hover:bg-[#c93a24]"
            >
              {t('options.next')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};