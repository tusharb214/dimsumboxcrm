 import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { posBillingApi, posSetupApi } from '../../../api/posServices';
import { CartItem, FranchiseProduct } from '../../../types/pos';
import { CategoryTabs } from './CategoryTabs';
import { ProductGrid } from './ProductGrid';
import { CartPanel } from './CartPanel';
import { CustomerSelector } from './CustomerSelector';
// import { BillingCustomer } from '../../../types/pos';
//  import { BillingCustomer, OrderType, PaymentMethod } from '../../../types/pos';
import { BillingCustomer, OrderType, PaymentMethod, PosOrderResponse } from '../../../types/pos';
import { OrderTypeSelector } from './OrderTypeSelector';
import { PaymentMethodSelector } from './PaymentMethodSelector';
import { useLanguage } from '../i18n/LanguageContext';
import { LanguageToggle } from './LanguageToggle';
import { localize, translateProductName } from '../i18n/productTranslations';
import { OptionPickerResult, OptionPickerSheet } from './OptionPickerSheet';
import { hasOptionSteps } from './optionSteps';
import { getStockInfo, piecesPerPlateOf, stockOwnerIdOf } from './stockUtils';

// Billing Screen — Product Categories + Product Grid + Cart, all backed by real DB data.
// Search, payment, and order placement land in later features.
export const BillingScreen: React.FC = () => {
  const { t, lang } = useLanguage();
  const [products, setProducts] = useState<FranchiseProduct[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);

  // Cart state
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [gstEnabled, setGstEnabled] = useState<boolean>(false);
  const [gstPercentage, setGstPercentage] = useState<number>(0);
  // Customer selection state
  const [customer, setCustomer] = useState<BillingCustomer>({
    customerType: 'WALK_IN',
    customerName: '',
    customerPhone: '',
  });
  // Checkout stage state — controls Cart vs Order-Type screen
  //  const [stage, setStage] = useState<'CART' | 'CHECKOUT'>('CART');
  const [stage, setStage] =
    useState<'CART' | 'CHECKOUT' | 'RECEIPT'>('CART');
  const [orderType, setOrderType] = useState<OrderType | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<PosOrderResponse | null>(null);
  // Product whose option steps are being picked (null = picker closed)
  const [pickerProduct, setPickerProduct] = useState<FranchiseProduct | null>(null);

  const handleProceedToCheckout = () => {
    if (cartItems.length === 0) {
      toast.error(t('cart.empty.toast'));
      return;
    }
    setStage('CHECKOUT');
  };

  const handleBackToCart = () => {
    setStage('CART');
  };

  const handleSelectOrderType = (type: OrderType) => {
    setOrderType(type);
  };

  const handleSelectPaymentMethod = (method: PaymentMethod) => {
    setPaymentMethod(method);
  };

  // Validates payment, calls checkout API — saves order/items/payment, auto-updates
  // Daily Sales + Dashboard + Notifications on the backend.
  const handleCompletePayment = async () => {
    if (cartItems.length === 0) {
      toast.error(t('cart.empty.toast'));
      return;
    }
    if (!orderType) {
      toast.error(t('orderType.select.toast'));
      return;
    }
    if (!paymentMethod) {
      toast.error(t('payment.select.toast'));
      return;
    }
    if (customer.customerType !== 'WALK_IN' && !customer.customerPhone.trim()) {
      toast.error(t('customer.enterPhone.toast'));
      return;
    }

    try {
      setProcessingPayment(true);
      const payload = {
        items: cartItems.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          optionIds: item.optionIds,
        })),
        customerType: customer.customerType,
        customerName: customer.customerName,
        customerPhone: customer.customerPhone,
        orderType,
        paymentMethod,
        discountPercent,
      };
      const res = await posBillingApi.checkout(payload as any);
      const order: PosOrderResponse = res.data?.data;
      setCompletedOrder(order);
      toast.success(t('checkout.paymentReceived', { invoice: order.invoiceNumber }));
      setStage('RECEIPT');
      // Stock changed on the backend — fetch the current values.
      refreshProducts();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || t('checkout.paymentFailed'));
      // A stock conflict is the usual cause — refresh so badges and limits are current.
      refreshProducts();
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleNewOrder = () => {
    setCartItems([]);
    setDiscountPercent(0);
    setCustomer({ customerType: 'WALK_IN', customerName: '', customerPhone: '' });
    setOrderType(null);
    setPaymentMethod(null);
    setCompletedOrder(null);
    setStage('CART');
  };
  useEffect(() => {
    loadBillingData();
  }, []);

  const loadBillingData = async () => {
    try {
      setLoading(true);
      const [productsRes, categoriesRes, settingsRes] = await Promise.all([
        posBillingApi.getProducts(),
        posBillingApi.getCategories(),
        posSetupApi.getSettings(),
      ]);
      setProducts(productsRes.data?.data || []);
      setCategories(categoriesRes.data?.data || []);
      const settings = settingsRes.data?.data;
      setGstEnabled(!!settings?.gstEnabled);
      setGstPercentage(settings?.gstPercentage || 0);
    } catch (err) {
      toast.error(t('checkout.loadFailed'));
    } finally {
      setLoading(false);
    }
  };

  // Re-fetches products (including current stockPieces) without the full loading state.
  const refreshProducts = async () => {
    try {
      const res = await posBillingApi.getProducts();
      setProducts(res.data?.data || []);
    } catch {
      // Keep the last known list; the next checkout is still validated by the backend.
    }
  };

  // English category -> Hindi category, taken from the loaded products.
  const categoryHi = useMemo(() => {
    const map: Record<string, string | null | undefined> = {};
    products.forEach((p) => {
      if (p.categoryHi && !map[p.category]) map[p.category] = p.categoryHi;
    });
    return map;
  }, [products]);

  const stockInfoOf = (product: FranchiseProduct) => getStockInfo(product, products, cartItems);

  const visibleProducts =
    activeCategory === 'ALL'
      ? products
      : products.filter((p) => p.category === activeCategory);

  // ─── Cart handlers ────────────────────────────────────────────────
  const productName = (product: FranchiseProduct) =>
    translateProductName(product.name, lang, product.nameHi);

  const handleSelectProduct = (product: FranchiseProduct) => {
    if (!product.isAvailable) {
      toast.error(`${productName(product)} ${t('product.unavailable')}`);
      return;
    }
    // Stock is shown as a Low / Out of Stock badge only — billing is never blocked by stock.
    if (hasOptionSteps(product)) {
      setPickerProduct(product);
      return;
    }
    addLine(product, { optionIds: [], optionPath: [], priceDelta: 0 });
  };

  const addLine = (product: FranchiseProduct, choice: OptionPickerResult) => {
    // Same product with different choices = separate cart line.
    const lineKey = choice.optionIds.length
      ? `${product.id}:${choice.optionIds.join('-')}`
      : String(product.id);

    setCartItems((prev) => {
      const existing = prev.find((item) => item.lineKey === lineKey);
      if (existing) {
        return prev.map((item) =>
          item.lineKey === lineKey ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...prev,
        {
          lineKey,
          productId: product.id,
          materialId: product.materialId,
          name: product.name,
          nameHi: product.nameHi,
          category: product.category,
          sellingPrice: product.sellingPrice + choice.priceDelta,
          quantity: 1,
          optionIds: choice.optionIds,
          optionPath: choice.optionPath,
          stockOwnerId: stockOwnerIdOf(product),
          piecesPerPlate: piecesPerPlateOf(product),
        },
      ];
    });
    const path = choice.optionPath.map((o) => localize(o.label, o.labelHi, lang));
    toast.success(`${[productName(product), ...path].join(' - ')} ${t('product.addedToCart')}`);
  };

  const handlePickerConfirm = (choice: OptionPickerResult) => {
    if (!pickerProduct) return;
    addLine(pickerProduct, choice);
    setPickerProduct(null);
  };

  const handleIncrement = (lineKey: string) => {
    setCartItems((prev) =>
      prev.map((item) =>
        item.lineKey === lineKey ? { ...item, quantity: item.quantity + 1 } : item
      )
    );
  };

  const handleDecrement = (lineKey: string) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.lineKey === lineKey ? { ...item, quantity: item.quantity - 1 } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveFromCart = (lineKey: string) => {
    setCartItems((prev) => prev.filter((item) => item.lineKey !== lineKey));
  };

  // ─── Cart totals ──────────────────────────────────────────────────
  const subtotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.sellingPrice * item.quantity, 0),
    [cartItems]
  );

  const discountAmount = useMemo(
    () => (subtotal * discountPercent) / 100,
    [subtotal, discountPercent]
  );

  const taxableAmount = subtotal - discountAmount;

  const taxAmount = useMemo(
    () => (gstEnabled ? (taxableAmount * gstPercentage) / 100 : 0),
    [gstEnabled, gstPercentage, taxableAmount]
  );

  const grandTotal = taxableAmount + taxAmount;



  return (
    <div className="min-h-screen bg-[#fff5f0] p-3 sm:p-6 overflow-x-hidden">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h1 className="text-xl font-semibold text-black">{t('billing.title')}</h1>
        <LanguageToggle />
      </div>

      {stage === 'CART' && (
        <>
          <CustomerSelector customer={customer} onChange={setCustomer} />

          <div className="flex flex-col lg:flex-row gap-6">
            <div className="flex-1 min-w-0">
              <CategoryTabs
                categories={categories}
                activeCategory={activeCategory}
                onSelect={setActiveCategory}
                categoryHi={categoryHi}
              />

              <ProductGrid
                products={visibleProducts}
                loading={loading}
                onSelectProduct={handleSelectProduct}
                getStockInfo={stockInfoOf}
              />
            </div>

            <div className="w-full lg:w-96 shrink-0">
              <CartPanel
                items={cartItems}
                discountPercent={discountPercent}
                gstEnabled={gstEnabled}
                gstPercentage={gstPercentage}
                subtotal={subtotal}
                discountAmount={discountAmount}
                taxAmount={taxAmount}
                grandTotal={grandTotal}
                onIncrement={handleIncrement}
                onDecrement={handleDecrement}
                onRemove={handleRemoveFromCart}
                onDiscountChange={setDiscountPercent}
                onProceed={handleProceedToCheckout}
              />
            </div>
          </div>
        </>
      )}

      {stage === 'CHECKOUT' && (
        <>
          <OrderTypeSelector
            orderType={orderType}
            onSelect={handleSelectOrderType}
            onBack={handleBackToCart}
          />

          <PaymentMethodSelector
            paymentMethod={paymentMethod}
            onSelect={handleSelectPaymentMethod}
          />
          <button
            onClick={handleCompletePayment}
            disabled={cartItems.length === 0 || !orderType || !paymentMethod || processingPayment}
            className={`w-full mt-6 py-4 rounded-lg font-semibold text-base transition-colors ${cartItems.length === 0 || !orderType || !paymentMethod || processingPayment
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                : 'bg-emerald-500 text-white hover:bg-emerald-600'
              }`}
          >
                  {processingPayment ? t('checkout.processing') : t('checkout.completePayment')}
          </button>
        </>
      )}

      {stage === 'RECEIPT' && completedOrder && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 max-w-md mx-auto text-center shadow-sm">
               <h2 className="text-emerald-600 text-lg font-semibold mb-2">{t('receipt.success')}</h2>
    <p className="text-slate-500 text-sm mb-4">{t('receipt.invoiceGenerated')}</p>

    <div className="bg-slate-50 rounded-lg p-4 text-left text-sm text-slate-600 space-y-1 mb-4">
      <div className="flex justify-between"><span>{t('receipt.invoiceNo')}</span><span className="text-black">{completedOrder.invoiceNumber}</span></div>
      <div className="flex justify-between"><span>{t('receipt.orderType')}</span><span className="text-black">{completedOrder.orderType}</span></div>
      <div className="flex justify-between"><span>{t('receipt.paymentMethod')}</span><span className="text-black">{completedOrder.paymentMethod}</span></div>
      <div className="flex justify-between"><span>{t('receipt.dateTime')}</span><span className="text-black">{new Date(completedOrder.billDateTime).toLocaleString()}</span></div>
      {completedOrder.items?.length > 0 && (
        <div className="pt-2 border-t border-slate-200">
          <p className="text-slate-500 text-xs mb-1">{t('receipt.items')}</p>
          {completedOrder.items.map((item, index) => {
            const options = lang === 'hi' && item.optionSummaryHi?.trim()
              ? item.optionSummaryHi
              : item.optionSummary;
            return (
              <div key={`${item.productId}-${index}`} className="flex justify-between gap-2 py-0.5">
                <span className="text-black min-w-0 break-words">
                  {item.quantity} × {translateProductName(item.name, lang, item.nameHi)}
                  {options ? <span className="block text-xs text-slate-500">{options}</span> : null}
                </span>
                <span className="text-black shrink-0">₹{item.lineTotal.toFixed(2)}</span>
              </div>
            );
          })}
        </div>
      )}
      <div className="flex justify-between pt-2 border-t border-slate-200"><span>{t('receipt.subtotal')}</span><span className="text-black">₹{completedOrder.subtotal.toFixed(2)}</span></div>
      {completedOrder.discountAmount > 0 && (
        <div className="flex justify-between"><span>{t('receipt.discount')}</span><span className="text-black">-₹{completedOrder.discountAmount.toFixed(2)}</span></div>
      )}
      {completedOrder.taxAmount > 0 && (
        <div className="flex justify-between"><span>{t('receipt.tax')}</span><span className="text-black">₹{completedOrder.taxAmount.toFixed(2)}</span></div>
      )}
      <div className="flex justify-between font-semibold pt-2 border-t border-slate-200"><span>{t('receipt.grandTotal')}</span><span className="text-emerald-600">₹{completedOrder.totalAmount.toFixed(2)}</span></div>
    </div>

    <button
      onClick={handleNewOrder}
      className="w-full py-3 rounded-lg font-semibold bg-[#E3422C] text-white hover:bg-[#c93a24] transition-colors"
    >
      {t('receipt.newOrder')}
    </button>
        </div>
      )}

      {pickerProduct && (
        <OptionPickerSheet
          product={pickerProduct}
          onConfirm={handlePickerConfirm}
          onClose={() => setPickerProduct(null)}
        />
      )}
    </div>
  );
};