 import React from 'react';
import { Minus, Plus, Trash2, ShoppingCart } from 'lucide-react';
import { CartItem } from '../../../types/pos';
import { useLanguage } from '../i18n/LanguageContext';
import { localize, translateProductName } from '../i18n/productTranslations';

interface CartPanelProps {
  items: CartItem[];
  discountPercent: number;
  gstEnabled: boolean;
  gstPercentage: number;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  grandTotal: number;
  onIncrement: (lineKey: string) => void;
  onDecrement: (lineKey: string) => void;
  onRemove: (lineKey: string) => void;
  onDiscountChange: (value: number) => void;
  // onDiscountChange: (value: number) => void;
  onProceed: () => void;
}

export const CartPanel: React.FC<CartPanelProps> = ({
  items,
  discountPercent,
  gstEnabled,
  gstPercentage,
  subtotal,
  discountAmount,
  taxAmount,
  grandTotal,
  onIncrement,
  onDecrement,
  onRemove,
  onDiscountChange,
    onProceed,
}) => {
  const { t, lang } = useLanguage();
  return (
    <div className="bg-[#fff5f0] border border-slate-800 rounded-xl p-4 flex flex-col h-full">
      <div className="flex items-center gap-2 mb-4">
        <ShoppingCart className="w-5 h-5 text-[#E3422C]" />
                <h2 className="text-black font-semibold">{t('cart.title')}</h2>
        {items.length > 0 && (
          <span className="ml-auto text-xs text-black">
            {items.reduce((sum, i) => sum + i.quantity, 0)} {t('cart.itemsSuffix')}
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <p className="text-[#E3422C] text-sm flex-1">
          {t('cart.empty')}
        </p>
      ) : (
        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {items.map((item) => (
            <div
              key={item.lineKey}
              className="bg-slate-950 border border-slate-800 rounded-lg p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-white text-sm font-medium truncate">{translateProductName(item.name, lang, item.nameHi)}</p>
                  {item.optionPath.length > 0 && (
                    <p className="text-amber-300 text-xs break-words">
                      {item.optionPath.map((o) => localize(o.label, o.labelHi, lang)).join(' - ')}
                    </p>
                  )}
                                    <p className="text-slate-500 text-xs">₹{item.sellingPrice.toFixed(2)} {t('cart.each')}</p>
                </div>
                <button
                  onClick={() => onRemove(item.lineKey)}
                  className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center text-slate-500 hover:text-red-400 transition-colors shrink-0"
                  aria-label={`Remove ${item.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between mt-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onDecrement(item.lineKey)}
                    className="w-11 h-11 flex items-center justify-center rounded-md bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors"
                    aria-label={`Decrease ${item.name} quantity`}
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="text-white text-sm w-6 text-center">{item.quantity}</span>
                  <button
                    onClick={() => onIncrement(item.lineKey)}
                    className="w-11 h-11 flex items-center justify-center rounded-md bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors"
                    aria-label={`Increase ${item.name} quantity`}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-sky-400 text-sm font-semibold">
                  ₹{(item.sellingPrice * item.quantity).toFixed(2)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-slate-800 mt-4 pt-4 space-y-2">
                 <div className="flex items-center justify-between text-sm text-black">
          <span>{t('cart.subtotal')}</span>
          <span>₹{subtotal.toFixed(2)}</span>
        </div>

        <div className="flex items-center justify-between text-sm text-black">
          <label htmlFor="cart-discount" className="flex items-center gap-2">
            {t('cart.discount')}
            <input
              id="cart-discount"
              type="number"
              min={0}
              max={100}
              value={discountPercent}
              onChange={(e) => {
                const val = Number(e.target.value);
                onDiscountChange(Number.isFinite(val) ? Math.min(Math.max(val, 0), 100) : 0);
              }}
              className="w-16 min-h-[44px] bg-slate-800 border border-slate-700 rounded px-2 text-white text-sm"
            />
            <span className="text-xs text-slate-500">%</span>
          </label>
          <span>-₹{discountAmount.toFixed(2)}</span>
        </div>

                 <div className="flex items-center justify-between text-sm text-black">
          <span>{t('cart.tax')}{gstEnabled ? ` (GST ${gstPercentage}%)` : ''}</span>
          <span>₹{taxAmount.toFixed(2)}</span>
        </div>

         
                   <div className="flex items-center justify-between text-[#E3422C] font-semibold text-base pt-2 border-t border-[#E3422C]">
          <span>{t('cart.grandTotal')}</span>
          <span className="text-[#E3422C]">₹{grandTotal.toFixed(2)}</span>
        </div>

        <button
          onClick={onProceed}
          disabled={items.length === 0}
          className={`w-full min-h-[48px] mt-3 py-3 rounded-lg font-semibold text-sm transition-colors ${
            items.length === 0
              ? 'bg-[#fff5f0] text-slate-500 cursor-not-allowed'
              : 'bg-[#E3422C] text-white hover:bg-sky-600'
          }`}
        >
          {t('cart.proceed')}
        </button>
      </div>
    </div>
  );
};