import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import FranchiseWarehousePanel from '../../components/warehouse/FranchiseWarehousePanel';

// Franchise: my own warehouse (stock bought from admin, waiting to go to the store)
const MyWarehousePage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="space-y-5 animate-[fadeIn_0.3s_ease-out]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-black">My Warehouse</h1>
          <p className="text-black text-sm mt-0.5">
            Stock you bought. Use <b>Take to Store</b> to add it to your POS stock.
          </p>
        </div>
        <button onClick={() => navigate('/dashboard/order')} className="btn-secondary">
          <ShoppingBag className="w-4 h-4" /> Place Order
        </button>
      </div>

      <FranchiseWarehousePanel mode="franchise" />
    </div>
  );
};

export default MyWarehousePage;