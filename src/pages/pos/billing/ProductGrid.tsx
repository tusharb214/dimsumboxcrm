 import React from 'react';
import { Layers } from 'lucide-react';
import { FranchiseProduct } from '../../../types/pos';
import { useLanguage } from '../i18n/LanguageContext';
import { translateProductName, translateCategory } from '../i18n/productTranslations';
import { StockInfo } from './stockUtils';
import { hasOptionSteps } from './optionSteps';

interface ProductGridProps {
  products: FranchiseProduct[];
  loading: boolean;
  onSelectProduct: (product: FranchiseProduct) => void;
  getStockInfo: (product: FranchiseProduct) => StockInfo;
}

export const ProductGrid: React.FC<ProductGridProps> = ({ products, loading, onSelectProduct, getStockInfo }) => {
  const { t, lang } = useLanguage();

  if (loading) {
    return <p className="text-slate-400">{t('product.loading')}</p>;
  }

  if (products.length === 0) {
    return <p className="text-slate-400">{t('product.empty')}</p>;
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
      {products.map((product) => {
        const stock = getStockInfo(product);
        return (
          <div
            key={product.id}
            onClick={() => onSelectProduct(product)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onSelectProduct(product);
            }}
            className="relative min-h-[96px] min-w-0 bg-[#E3422C] border border-[#fff5f0] rounded-xl p-3 sm:p-4 cursor-pointer active:scale-[0.97] transition-all select-none"
          >
            <p className="text-white font-medium leading-snug line-clamp-2 break-words">
              {translateProductName(product.name, lang, product.nameHi)}
            </p>
            <p className="text-white text-xs mt-1 truncate">
              {translateCategory(product.category, lang, product.categoryHi)}
            </p>
            <p className="text-white font-semibold mt-2">₹{product.sellingPrice.toFixed(2)}</p>

            <div className="flex flex-wrap gap-1 mt-2">
              {stock.status === 'OUT' && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white text-red-700">
                  {t('stock.out')}
                </span>
              )}
              {stock.status === 'LOW' && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                  {t('stock.low')} · {t('stock.platesLeft', { count: stock.platesLeft })}
                </span>
              )}
              {hasOptionSteps(product) && (
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-white/20 text-white">
                  <Layers className="w-3 h-3" />
                  {t('product.hasOptions')}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};