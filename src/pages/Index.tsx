import { useState, useEffect } from "react";
import biscuitposLogo from "@/assets/biscuitpos-logo.png";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { 
  Home, 
  Receipt, 
  BarChart3, 
  Menu, 
  ClipboardList, 
  Settings, 
  Plus, 
  Minus,
  ShoppingCart,
  CreditCard,
  Trash2,
  Search,
  Printer,
  Download,
  Calendar,
  FileText,
  Shield,
  LogOut,
  Save,
  TrendingUp,
  Store,
  Mail,
  Phone,
  MapPin,
  Hash,
  RefreshCw,
  Pencil,
  Lock
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { MenuManager, MenuItem } from "@/components/MenuManager";
import { ReceiptPreview } from "@/components/ReceiptPreview";
import ReportsSection from "@/components/ReportsSection";
import { generateDailySalesPDF, generateMonthlySalesPDF, RestaurantSettings } from "@/lib/pdf";
import POSLoginScreen from "@/components/POSLoginScreen";
import AdminLoginScreen from "@/components/AdminLoginScreen";
import SuperAdminDashboard from "@/components/SuperAdminDashboard";
import { DigitalMenuSettings } from "@/components/DigitalMenuSettings";
import { OrderEditDialog } from "@/components/OrderEditDialog";
import { TableGrid, PosTable } from "@/components/TableGrid";
import { RenameTableDialog } from "@/components/RenameTableDialog";
import { RecordPaymentDialog, PendingOrderInfo } from "@/components/RecordPaymentDialog";
import { PostBillDialog } from "@/components/PostBillDialog";
import { printReceipt } from "@/lib/print";
import { PopularItems } from "@/components/PopularItems";
import { supabase } from "@/integrations/supabase/client";

import burgerImage from "@/assets/burger.jpg";
import pizzaImage from "@/assets/pizza.jpg";
import pastaImage from "@/assets/pasta.jpg";
import cokeImage from "@/assets/coke.jpg";

interface CartItem extends MenuItem {
  quantity: number;
}

interface OrderPayment {
  method: string;
  amount: number;
  created_at?: string;
}

interface Order {
  id: string;
  serverId?: string; // Server UUID for editing
  items: CartItem[];
  total: number;
  paymentMethod: string;
  timestamp: Date;
  status: string;
  orderType?: string;
  tableLabel?: string;
  tableNumber?: number;
  paymentStatus?: 'pending' | 'partial' | 'paid';
  amountPaid?: number;
  payments?: OrderPayment[];
}

interface EnhancedRestaurantSettings extends RestaurantSettings {
  fssaiNumber?: string;
  gstInclusive?: boolean;
}

interface ItemSalesData {
  item_name: string;
  total_quantity: number;
  total_revenue: number;
  order_count: number;
}

const defaultMenuItems: MenuItem[] = [
  { id: "1", name: "Classic Burger", price: 120, image: burgerImage, category: "Mains" },
  { id: "2", name: "Margherita Pizza", price: 250, image: pizzaImage, category: "Mains" },
  { id: "3", name: "Creamy Pasta", price: 180, image: pastaImage, category: "Mains" },
  { id: "4", name: "Coca Cola", price: 60, image: cokeImage, category: "Beverages" },
];

const defaultSettings: EnhancedRestaurantSettings = {
  name: "My Restaurant",
  address: "123 Restaurant Street, City",
  phone: "+91 12345 67890",
  email: "info@myrestaurant.com",
  taxRate: 0,
  fssaiNumber: "",
  gstInclusive: false
};

export default function BillingApp() {
  // Authentication states
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [posAccountData, setPosAccountData] = useState<any>(null);
  const [userRole, setUserRole] = useState<'owner' | 'viewer'>('owner');
  
  // Existing states
  const [activeTab, setActiveTab] = useState("home");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [settings, setSettings] = useState<EnhancedRestaurantSettings>(defaultSettings);
  const [searchTerm, setSearchTerm] = useState("");
  const [receiptPreview, setReceiptPreview] = useState<{ isOpen: boolean; order: Order | null }>({
    isOpen: false,
    order: null
  });
  const [categories, setCategories] = useState<string[]>(['General']);
  const [privacyMode, setPrivacyMode] = useState(false);
  const [itemSalesData, setItemSalesData] = useState<ItemSalesData[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSavingMenu, setIsSavingMenu] = useState(false);
  const [orderEditDialog, setOrderEditDialog] = useState<{
    isOpen: boolean;
    order: { id: string; order_number: string; payment_method: string; total_amount: number } | null;
  }>({ isOpen: false, order: null });
  const [editableOrders, setEditableOrders] = useState<Set<string>>(new Set());
  const [orderType, setOrderType] = useState<"dine_in" | "parcel">("parcel");
  const [tables, setTables] = useState<PosTable[]>([]);
  const [tableCount, setTableCount] = useState<number>(0);
  const [tableCountInput, setTableCountInput] = useState<number>(0);
  const [isSavingTableCount, setIsSavingTableCount] = useState(false);
  const [activeTable, setActiveTable] = useState<PosTable | null>(null);
  const [orderTypeInitialized, setOrderTypeInitialized] = useState(false);
  const [renameDialog, setRenameDialog] = useState<{ open: boolean; table: PosTable | null }>({ open: false, table: null });
  const [orderTypeFilter, setOrderTypeFilter] = useState<'all' | 'dine_in' | 'parcel' | 'takeaway'>('all');
  const [orderSort, setOrderSort] = useState<'newest' | 'oldest' | 'high' | 'low'>('newest');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'pending' | 'paid' | 'all'>('pending');
  const [recordPaymentDialog, setRecordPaymentDialog] = useState<{ open: boolean; order: PendingOrderInfo | null }>({ open: false, order: null });
  const [postBillOrder, setPostBillOrder] = useState<Order | null>(null);
  const { toast } = useToast();

  // Auto-login from localStorage on mount
  useEffect(() => {
    const savedSession = localStorage.getItem('posSession');
    if (savedSession) {
      try {
        const accountData = JSON.parse(savedSession);
        setIsLoggedIn(true);
        setPosAccountData(accountData);
        setUserRole(accountData.role || 'owner');
        setSettings(prev => ({
          ...prev,
          name: accountData.restaurant_name
        }));
      } catch (e) {
        console.error("Failed to parse saved session", e);
      }
    }
    
    const savedAdmin = localStorage.getItem('adminSession');
    if (savedAdmin === 'true') {
      setIsAdmin(true);
    }
  }, []);

  // Load data from server when account changes
  useEffect(() => {
    if (!posAccountData?.account_id) return;
    loadServerData();
  }, [posAccountData]);

  // Auto-save cart to active table session (debounced)
  useEffect(() => {
    if (orderType !== 'dine_in' || !activeTable) return;
    // Don't auto-save empty carts — would re-occupy a just-released/free table
    if (cart.length === 0 && !activeTable.session) return;
    if (cart.length === 0) return;
    const t = setTimeout(() => {
      persistTableCart(activeTable.id, cart);
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, activeTable?.id, orderType]);

  const loadServerData = async () => {
    if (!posAccountData?.account_id) return;
    
    setIsLoadingData(true);
    try {
      // Load settings
      const { data: settingsData, error: settingsError } = await supabase.rpc('get_pos_settings', {
        p_account_id: posAccountData.account_id
      });

      if (settingsError) throw settingsError;

      const settingsResult = settingsData as any;
      if (settingsResult?.success && settingsResult.data) {
        setSettings({
          name: settingsResult.data.restaurant_name,
          address: settingsResult.data.address || "",
          phone: settingsResult.data.phone || "",
          email: settingsResult.data.email || "",
          taxRate: settingsResult.data.tax_rate || 0,
          fssaiNumber: settingsResult.data.fssai_number || "",
          gstInclusive: settingsResult.data.gst_inclusive || false
        });
        setPrivacyMode(settingsResult.data.privacy_mode || false);
      } else {
        // Use default settings with account name
        setSettings({
          ...defaultSettings,
          name: posAccountData.restaurant_name
        });
      }

      // Load other independent data concurrently
      const loadOrdersPromise = (async () => {
        const { data: ordersData, error: ordersError } = await supabase.rpc('get_orders', {
          p_account_id: posAccountData.account_id
        });
        
        if (ordersError) {
          console.error('Error loading orders:', ordersError);
          return;
        }

        const ordersResult = ordersData as any;
        if (ordersResult?.success) {
          const serverOrders = ordersResult.data || [];
          const editableSet = new Set<string>();

          // To avoid making 200+ API calls to `can_edit_order`, we fetch the setting ONCE
          // and replicate the exact same logic locally. This is the ONLY correct way 
          // to handle this without modifying the Supabase backend.
          let editMode = "time_limited";
          let editMinutes = 30;
          try {
            const { data: adminSettingsData } = await supabase.rpc("get_admin_settings");
            const adminSettings = adminSettingsData as any;
            if (adminSettings?.success && adminSettings.data) {
              const orderEditSetting = adminSettings.data.find((s: any) => s.setting_key === "order_edit_mode");
              if (orderEditSetting) {
                editMode = orderEditSetting.setting_value;
                if (orderEditSetting.setting_metadata?.minutes) {
                  editMinutes = orderEditSetting.setting_metadata.minutes;
                }
              }
            }
          } catch (e) {
            console.error("Could not fetch admin settings", e);
          }

          const now = new Date();
          for (const order of serverOrders) {
            let canEdit = false;
            
            // This exactly matches the logic inside the `can_edit_order` RPC
            if (editMode === "off") {
              canEdit = false;
            } else if (editMode === "unlimited") {
              canEdit = true;
            } else {
              // time_limited logic
              const orderTime = new Date(order.created_at);
              const orderAgeMinutes = (now.getTime() - orderTime.getTime()) / 1000 / 60;
              if (orderAgeMinutes <= editMinutes) {
                canEdit = true;
              }
            }

            if (canEdit) {
              editableSet.add(order.id);
            }
          }

          setEditableOrders(editableSet);

          setOrders(serverOrders.map((order: any) => ({
            id: order.order_number,
            serverId: order.id,
            items: order.items.map((item: any) => ({
              id: `${order.id}-${item.item_name}`,
              name: item.item_name,
              price: parseFloat(item.unit_price),
              quantity: item.quantity,
              category: "",
              image: ""
            })),
            total: parseFloat(order.total_amount),
            paymentMethod: order.payment_method || 'pending',
            timestamp: new Date(order.created_at),
            status: order.payment_status === 'paid' ? 'Paid' : order.payment_status === 'partial' ? 'Partial' : 'Pending',
            orderType: order.order_type || 'takeaway',
            tableNumber: order.table_number ?? undefined,
            paymentStatus: (order.payment_status || 'pending') as 'pending' | 'partial' | 'paid',
            amountPaid: parseFloat(order.amount_paid ?? 0),
            payments: (order.payments || []).map((p: any) => ({
              method: p.method,
              amount: parseFloat(p.amount),
              created_at: p.created_at,
            })),
          })));
        }
      })();

      // Run independent data fetches in parallel
      await Promise.all([
        loadMenuFromServer(),
        loadItemSalesData(),
        loadTables(),
        loadOrdersPromise
      ]);

    } catch (error) {
      console.error('Error loading server data:', error);
      toast({
        title: "Error loading data",
        description: "Failed to load data from server. Using local data.",
        variant: "destructive"
      });
    } finally {
      setIsLoadingData(false);
    }
  };

  const loadItemSalesData = async () => {
    if (!posAccountData?.account_id) return;
    
    try {
      const { data: salesData, error } = await supabase.rpc('get_item_sales', {
        p_account_id: posAccountData.account_id,
        p_days: 30
      });

      if (error) throw error;

      const salesResult = salesData as any;
      if (salesResult?.success) {
        setItemSalesData(salesResult.data || []);
      }
    } catch (error) {
      console.error('Error loading sales data:', error);
    }
  };

  const loadTables = async () => {
    if (!posAccountData?.account_id) return;
    try {
      const { data, error } = await supabase.rpc('list_pos_tables', { p_account_id: posAccountData.account_id });
      if (error) throw error;
      
      const res = data as any;
      if (res?.success) {
        const tcount = res.data?.table_count || 0;
        setTables((res.data?.tables || []) as PosTable[]);
        setTableCount(tcount);
        setTableCountInput(tcount);
        // Initial default: dine_in if tables exist, else parcel
        if (!orderTypeInitialized) {
          setOrderType(tcount > 0 ? 'dine_in' : 'parcel');
          setOrderTypeInitialized(true);
        }
        // Refresh active table reference
        if (activeTable) {
          const updated = (res.data?.tables || []).find((t: PosTable) => t.id === activeTable.id);
          setActiveTable(updated || null);
        }
      }
    } catch (e) {
      console.error('Error loading tables:', e);
    }
  };

  const saveTableCount = async () => {
    if (!posAccountData?.account_id || isSavingTableCount) return;
    const n = Math.max(0, Math.min(10, Math.floor(tableCountInput || 0)));
    setIsSavingTableCount(true);
    try {
      const { data } = await supabase.rpc('update_pos_table_count', {
        p_account_id: posAccountData.account_id,
        p_count: n,
      });
      const res = data as any;
      if (res?.success) {
        toast({ title: 'Tables updated', description: `Number of tables set to ${n}.` });
        await loadTables();
        // Re-evaluate default order type after change
        if (n === 0) {
          setOrderType('parcel');
          setActiveTable(null);
          setCart([]);
        } else if (orderType === 'parcel') {
          setOrderType('dine_in');
        }
      } else {
        toast({ title: 'Error', description: res?.message || 'Failed to update tables', variant: 'destructive' });
      }
    } catch (e) {
      console.error(e);
      toast({ title: 'Error', description: 'Failed to update tables', variant: 'destructive' });
    } finally {
      setIsSavingTableCount(false);
    }
  };

  const persistTableCart = async (tableId: string, items: CartItem[]) => {
    if (!posAccountData?.account_id) return;
    const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
    let tax = 0;
    if (settings.taxRate > 0) {
      tax = settings.gstInclusive
        ? (subtotal * settings.taxRate) / (100 + settings.taxRate)
        : (subtotal * settings.taxRate) / 100;
    }
    const total = settings.gstInclusive || settings.taxRate === 0 ? subtotal : subtotal + tax;
    try {
      await supabase.rpc('upsert_table_session', {
        p_account_id: posAccountData.account_id,
        p_table_id: tableId,
        p_items: items.map(i => ({ name: i.name, quantity: i.quantity, price: i.price, total: i.price * i.quantity, image: i.image, category: i.category })),
        p_subtotal: subtotal,
        p_tax: tax,
        p_total: total,
      });
      await loadTables();
    } catch (e) {
      console.error('Error saving table session:', e);
    }
  };

  const handleSelectTable = (table: PosTable) => {
    setActiveTable(table);
    const items = (table.session?.items || []).map((it: any, idx: number) => ({
      id: `${table.id}-${idx}-${it.name}`,
      name: it.name,
      price: Number(it.price),
      quantity: Number(it.quantity),
      image: it.image || '',
      category: it.category || '',
    })) as CartItem[];
    setCart(items);
  };

  const handleReleaseTable = async () => {
    if (!activeTable?.session || !posAccountData?.account_id) return;
    const msg = activeTable.status === 'billed'
      ? `Release ${activeTable.label}? The unpaid bill will be discarded.`
      : `Release ${activeTable.label}? Any unsaved items will be discarded.`;
    if (!confirm(msg)) return;
    try {
      await supabase.rpc('close_table_session', {
        p_account_id: posAccountData.account_id,
        p_session_id: activeTable.session.id,
      });
      toast({ title: 'Table released', description: `${activeTable.label} is now free.` });
      setActiveTable(null);
      setCart([]);
      await loadTables();
    } catch (e) {
      console.error(e);
    }
  };

  const handleRenameTable = async (table: PosTable, newLabel: string) => {
    if (!posAccountData?.account_id) return;
    try {
      const { data } = await supabase.rpc('rename_pos_table', {
        p_account_id: posAccountData.account_id,
        p_table_id: table.id,
        p_label: newLabel,
      });
      const res = data as any;
      if (res?.success) {
        toast({ title: 'Table renamed' });
        await loadTables();
        if (activeTable?.id === table.id) {
          setActiveTable(prev => prev ? { ...prev, label: newLabel || `Table ${prev.table_number}` } : prev);
        }
      } else {
        toast({ title: 'Error', description: res?.message || 'Rename failed', variant: 'destructive' });
      }
    } catch (e) { console.error(e); }
  };

  const generateTableBill = async (sessionId: string) => {
    if (!posAccountData?.account_id || !activeTable) return;
    try {
      const { data, error } = await supabase.rpc('generate_table_bill', {
        p_account_id: posAccountData.account_id,
        p_session_id: sessionId,
        p_payment_method: null as any,
      });
      if (error) throw error;
      const res = data as any;
      if (res?.success) {
        const sub = cart.reduce((s, i) => s + i.price * i.quantity, 0);
        const totalAmt = settings.gstInclusive || settings.taxRate === 0
          ? sub
          : sub + (sub * settings.taxRate) / 100;
        const newOrder: Order = {
          id: res.order_number,
          items: [...cart],
          total: totalAmt,
          paymentMethod: 'pending',
          timestamp: new Date(),
          status: 'Pending',
          orderType: 'dine_in',
          tableLabel: activeTable.label || `Table ${activeTable.table_number}`,
          tableNumber: activeTable.table_number,
          paymentStatus: 'pending',
          amountPaid: 0,
          payments: [],
        };
        printReceipt(newOrder, settings);
        setPostBillOrder(newOrder);
        toast({
          title: 'Bill generated',
          description: `${activeTable.label} — collect payment via Orders › Pending.`,
        });
        setCart([]);
        setActiveTable(null);
        await loadTables();
        await loadServerData();
      } else {
        toast({ title: 'Error', description: res?.message || 'Failed to bill', variant: 'destructive' });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const saveSettingsToServer = async () => {
    if (!posAccountData?.account_id || isSavingSettings) return;
    
    setIsSavingSettings(true);
    try {
      const { data, error } = await supabase.rpc('upsert_pos_settings', {
        p_account_id: posAccountData.account_id,
        p_restaurant_name: settings.name,
        p_address: settings.address,
        p_phone: settings.phone,
        p_email: settings.email,
        p_fssai_number: settings.fssaiNumber,
        p_tax_rate: settings.taxRate,
        p_gst_inclusive: settings.gstInclusive,
        p_privacy_mode: privacyMode
      });

      const result = data as any;
      if (result?.success) {
        toast({
          title: "Settings saved",
          description: "Settings have been saved to server successfully.",
        });
      } else {
        throw new Error('Failed to save settings');
      }
    } catch (error) {
      console.error('Error saving settings:', error);
      toast({
        title: "Error saving settings",
        description: "Failed to save settings to server.",
        variant: "destructive"
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const saveMenuToServer = async () => {
    if (!posAccountData?.account_id || isSavingMenu) return;
    
    setIsSavingMenu(true);
    try {
      // Save categories first
      await supabase.rpc('upsert_categories', {
        p_account_id: posAccountData.account_id,
        p_categories: categories
      });

      // Get current server items to identify deletions
      const { data: serverItemsData } = await supabase.rpc('list_menu_items', {
        p_account_id: posAccountData.account_id
      });

      const serverResult = serverItemsData as any;
      const serverItems = serverResult?.success ? serverResult.data || [] : [];
      
      // Helper function to check if ID is a valid UUID
      const isValidUUID = (id: string) => {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        return id && uuidRegex.test(id);
      };

      // Delete items that exist on server but not in local menuItems
      const localItemIds = menuItems.filter(item => isValidUUID(item.id)).map(item => item.id);
      const serverItemsToDelete = serverItems.filter((serverItem: any) => 
        !localItemIds.includes(serverItem.id)
      );

      for (const itemToDelete of serverItemsToDelete) {
        await supabase.rpc('delete_menu_item', {
          p_account_id: posAccountData.account_id,
          p_item_id: itemToDelete.id
        });
      }

      // Save each menu item and update with returned IDs
      const updatedItems = [];
      for (const item of menuItems) {
        const { data } = await supabase.rpc('upsert_menu_item', {
          p_account_id: posAccountData.account_id,
          p_name: item.name,
          p_price: item.price,
          p_category: item.category,
          p_item_id: isValidUUID(item.id) ? item.id : null,
          p_image: item.image
        });

        const result = data as any;
        if (result?.success) {
          updatedItems.push({ ...item, id: result.id });
        } else {
          updatedItems.push(item);
        }
      }
      
      // Re-fetch menu items from server to ensure consistency
      await loadMenuFromServer();

      toast({
        title: "Menu saved",
        description: "Menu items have been saved to server successfully.",
      });
    } catch (error) {
      console.error('Error saving menu:', error);
      toast({
        title: "Error saving menu",
        description: "Failed to save menu to server.",
        variant: "destructive"
      });
    } finally {
      setIsSavingMenu(false);
    }
  };

  const loadMenuFromServer = async () => {
    if (!posAccountData?.account_id) return;
    
    try {
      // Load menu items
      const { data: itemsData, error: itemsError } = await supabase.rpc('list_menu_items', {
        p_account_id: posAccountData.account_id
      });

      if (itemsError) throw itemsError;

      const itemsResult = itemsData as any;
      if (itemsResult?.success) {
        const serverItems = itemsResult.data || [];
        setMenuItems(serverItems.map((item: any) => ({
          id: item.id,
          name: item.name,
          price: parseFloat(item.price),
          category: item.category,
          image: item.image || ""
        })));
      }

      // Load categories
      const { data: categoriesData, error: categoriesError } = await supabase.rpc('get_categories', {
        p_account_id: posAccountData.account_id
      });
      
      if (categoriesError) throw categoriesError;

      const categoriesResult = categoriesData as any;
      if (categoriesResult?.success) {
        setCategories(categoriesResult.data || ["General"]);
      }
    } catch (error) {
      console.error('Error loading menu from server:', error);
      toast({
        title: "Error loading menu",
        description: "Failed to load menu from server.",
        variant: "destructive"
      });
    }
  };

  const addToCart = (item: MenuItem) => {
    setCart(prevCart => {
      const existingItem = prevCart.find(cartItem => cartItem.id === item.id);
      if (existingItem) {
        return prevCart.map(cartItem =>
          cartItem.id === item.id
            ? { ...cartItem, quantity: cartItem.quantity + 1 }
            : cartItem
        );
      }
      return [...prevCart, { ...item, quantity: 1 }];
    });
    toast({
      title: "Item added to cart",
      description: `${item.name} has been added to your cart.`,
    });
  };

  const removeFromCart = (itemId: string) => {
    setCart(prevCart => {
      const existingItem = prevCart.find(cartItem => cartItem.id === itemId);
      if (existingItem && existingItem.quantity > 1) {
        return prevCart.map(cartItem =>
          cartItem.id === itemId
            ? { ...cartItem, quantity: cartItem.quantity - 1 }
            : cartItem
        );
      }
      return prevCart.filter(cartItem => cartItem.id !== itemId);
    });
  };

  const clearCart = () => {
    setCart([]);
  };

  const getTotalPrice = () => {
    const subtotal = cart.reduce((total, item) => total + (item.price * item.quantity), 0);
    
    if (settings.gstInclusive || settings.taxRate === 0) {
      return subtotal;
    }
    
    // GST is extra
    const gstAmount = (subtotal * settings.taxRate) / 100;
    return subtotal + gstAmount;
  };

  const getSubtotal = () => {
    return cart.reduce((total, item) => total + (item.price * item.quantity), 0);
  };

  const getGSTAmount = () => {
    if (settings.taxRate === 0) return 0;
    
    const subtotal = getSubtotal();
    
    if (settings.gstInclusive) {
      // Calculate GST from inclusive price
      return (subtotal * settings.taxRate) / (100 + settings.taxRate);
    } else {
      // Calculate GST as extra
      return (subtotal * settings.taxRate) / 100;
    }
  };

  const generateBill = async () => {
    if (cart.length === 0) {
      toast({
        title: "Cart is empty",
        description: "Please add items to cart before generating a bill.",
        variant: "destructive"
      });
      return;
    }

    // Dine-in: generate bill via table session
    if (orderType === 'dine_in') {
      if (!activeTable?.session) {
        if (!activeTable) {
          toast({ title: 'Select a table first', variant: 'destructive' });
          return;
        }
        await persistTableCart(activeTable.id, cart);
        const { data: refresh } = await supabase.rpc('list_pos_tables', { p_account_id: posAccountData.account_id });
        const tablesNow = ((refresh as any)?.data?.tables || []) as PosTable[];
        const refreshed = tablesNow.find(t => t.id === activeTable.id);
        if (!refreshed?.session) {
          toast({ title: 'Could not start session', variant: 'destructive' });
          return;
        }
        setActiveTable(refreshed);
        setTables(tablesNow);
        await generateTableBill(refreshed.session.id);
        return;
      }
      await generateTableBill(activeTable.session.id);
      return;
    }

    const orderTotal = getTotalPrice();
    const orderNumber = `ORD-${Date.now()}`;

    const newOrder: Order = {
      id: orderNumber,
      items: [...cart],
      total: orderTotal,
      paymentMethod: 'pending',
      timestamp: new Date(),
      status: "Pending",
      orderType: orderType,
      paymentStatus: 'pending',
      amountPaid: 0,
      payments: [],
    };

    setOrders(prevOrders => [newOrder, ...prevOrders]);
    setCart([]);
    printReceipt(newOrder, settings);
    setPostBillOrder(newOrder);

    if (posAccountData?.account_id) {
      try {
        const orderItems = cart.map(item => ({
          name: item.name,
          quantity: item.quantity,
          price: item.price,
          total: item.price * item.quantity
        }));

        const { data } = await supabase.rpc('create_order', {
          p_account_id: posAccountData.account_id,
          p_order_number: orderNumber,
          p_total_amount: orderTotal,
          p_payment_method: null as any,
          p_items: orderItems,
          p_order_type: orderType,
          p_table_number: null,
        });

        const orderResult = data as any;
        if (orderResult?.success) {
          await loadServerData();
        }
      } catch (error) {
        console.error('Error saving order to server:', error);
      }
    }

    toast({
      title: "Bill generated",
      description: `${orderNumber} — collect payment via Orders › Pending.`,
    });
  };

  const handleSettingsChange = (field: keyof EnhancedRestaurantSettings, value: string | number | boolean) => {
    setSettings(prev => ({ ...prev, [field]: value }));
  };

  const handleCategoriesChange = (newCategories: string[]) => {
    setCategories(newCategories);
  };

  const generateDailyReport = (date?: Date) => {
    const targetDate = date || new Date();
    const pdf = generateDailySalesPDF(orders, targetDate, settings);
    pdf.save(`daily-report-${targetDate.toISOString().split('T')[0]}.pdf`);
    
    toast({
      title: "Report Generated",
      description: "Daily sales report has been downloaded.",
    });
  };

  const generateMonthlyReport = (month?: number, year?: number) => {
    const now = new Date();
    const targetMonth = month ?? now.getMonth();
    const targetYear = year ?? now.getFullYear();
    const pdf = generateMonthlySalesPDF(orders, targetMonth, targetYear, settings);
    pdf.save(`monthly-report-${targetYear}-${String(targetMonth + 1).padStart(2, '0')}.pdf`);
    
    toast({
      title: "Report Generated", 
      description: "Monthly sales report has been downloaded.",
    });
  };

  const today = new Date();
  const todayOrders = orders.filter(order => {
    const orderDate = new Date(order.timestamp);
    return orderDate.toDateString() === today.toDateString();
  });

  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - today.getDay());
  const weekOrders = orders.filter(order => {
    const orderDate = new Date(order.timestamp);
    return orderDate >= weekStart && orderDate <= today;
  });
  const weekRevenue = weekOrders.reduce((sum, order) => sum + order.total, 0);

  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthOrders = orders.filter(order => {
    const orderDate = new Date(order.timestamp);
    return orderDate >= monthStart && orderDate <= today;
  });
  const monthRevenue = monthOrders.reduce((sum, order) => sum + order.total, 0);

  const filteredItems = menuItems.filter(item =>
    item.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const groupedItems = (() => {
    const groups: Record<string, MenuItem[]> = {};
    for (const it of filteredItems) {
      const key = it.category || 'Uncategorized';
      (groups[key] ||= []).push(it);
    }
    const known = categories.filter(c => groups[c]?.length);
    const extras = Object.keys(groups).filter(c => !categories.includes(c)).sort();
    return [...known, ...extras].map(name => ({ name, items: groups[name] }));
  })();
  const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  // Authentication handlers
  const handlePOSLogin = (accountData: any) => {
    setIsLoggedIn(true);
    setPosAccountData(accountData);
    setUserRole(accountData.role || 'owner');
    
    // Persist session across page refreshes
    localStorage.setItem('posSession', JSON.stringify(accountData));

    // Clear existing data first
    setOrders([]);
    setMenuItems([]);
    setCategories(['General']);
    setPrivacyMode(false);
    setSettings({
      name: accountData.restaurant_name,
      address: "",
      phone: "",
      email: "",
      taxRate: 0,
      fssaiNumber: "",
      gstInclusive: false
    });
    // Load server data immediately
    setTimeout(() => loadServerData(), 100);
  };

  const handleAdminLogin = () => {
    setIsAdmin(true);
    setShowAdminLogin(false);
    localStorage.setItem('adminSession', 'true');
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setIsAdmin(false);
    setPosAccountData(null);
    setShowAdminLogin(false);
    
    // Clear persisted sessions
    localStorage.removeItem('posSession');
    localStorage.removeItem('adminSession');
    
    // Clear all state data
    setOrders([]);
    setMenuItems([]);
    setCategories(['General']);
    setPrivacyMode(false);
    setSettings(defaultSettings);
    setCart([]);
    setItemSalesData([]);
    setTables([]);
    setTableCount(0);
    setActiveTable(null);
    setOrderType("parcel");
    setOrderTypeInitialized(false);
    // Reset to home tab
    setActiveTab("home");
  };

  const getDaysRemaining = () => {
    if (!posAccountData?.license_valid_until) return 0;
    const validUntil = new Date(posAccountData.license_valid_until);
    const today = new Date();
    const diffTime = validUntil.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  // Show admin dashboard if admin is logged in
  if (isAdmin) {
    return <SuperAdminDashboard onLogout={handleLogout} />;
  }

  // Show admin login screen
  if (showAdminLogin) {
    return (
      <AdminLoginScreen 
        onLoginSuccess={handleAdminLogin}
        onBackToPOS={() => setShowAdminLogin(false)}
      />
    );
  }

  // Show POS login screen if not logged in
  if (!isLoggedIn) {
    return (
      <div className="relative">
        <POSLoginScreen onLoginSuccess={handlePOSLogin} />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowAdminLogin(true)}
          className="absolute top-4 right-4 text-xs"
        >
          <Shield className="mr-1 h-3 w-3" />
          Admin
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-surface p-4 max-w-md mx-auto">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid grid-cols-6 gap-1 bg-card shadow-lg rounded-2xl p-1 mb-8 h-auto">
          <TabsTrigger value="home" className="flex flex-col items-center py-2 px-1 rounded-xl">
            <Home size={20} />
            <span className="text-xs mt-1">Home</span>
          </TabsTrigger>
          <TabsTrigger value="bill" className="flex flex-col items-center py-2 px-1 rounded-xl">
            <Receipt size={20} />
            <span className="text-xs mt-1">Bill</span>
          </TabsTrigger>
          {(() => {
            const pendingCount = orders.filter(o => o.paymentStatus !== 'paid').length;
            const hasPending = pendingCount > 0;
            return (
              <TabsTrigger value="orders" className={`relative flex flex-col items-center py-2 px-1 rounded-xl ${hasPending ? 'text-destructive' : ''}`}>
                <div className="relative">
                  <ClipboardList size={20} />
                  {hasPending && (
                    <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-1 rounded-full bg-destructive text-destructive-foreground text-[9px] font-bold flex items-center justify-center">
                      {pendingCount > 9 ? '9+' : pendingCount}
                    </span>
                  )}
                </div>
                <span className="text-xs mt-1">Orders</span>
              </TabsTrigger>
            );
          })()}
          <TabsTrigger value="menu" className="flex flex-col items-center py-2 px-1 rounded-xl">
            <Menu size={20} />
            <span className="text-xs mt-1">Menu</span>
          </TabsTrigger>
          <TabsTrigger value="reports" className="flex flex-col items-center py-2 px-1 rounded-xl">
            <BarChart3 size={20} />
            <span className="text-xs mt-1">Reports</span>
          </TabsTrigger>
          <TabsTrigger value="settings" className={`flex flex-col items-center py-2 px-1 rounded-xl ${userRole === 'viewer' ? 'opacity-50 cursor-not-allowed' : ''}`} disabled={userRole === 'viewer'}>
            <Settings size={20} />
            <span className="text-xs mt-1">Settings</span>
          </TabsTrigger>
        </TabsList>

        {/* Home Dashboard */}
        <TabsContent value="home" className="mt-2">
          <div className="space-y-4">
        <div className="flex justify-between items-center mb-6">
          <div>
            <img src={biscuitposLogo} alt="BiscuitPOS" className="h-9 mb-2 select-none" />
            <p className="text-muted-foreground">
              {userRole === 'viewer' && <span className="text-blue-600 font-medium">[View-Only] </span>}
              Manage your restaurant operations
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <span className="text-sm font-medium">Privacy</span>
            <Switch
              checked={privacyMode}
              onCheckedChange={setPrivacyMode}
              disabled={userRole === 'viewer'}
            />
          </div>
        </div>
            
            <div className="grid gap-4">
              <Card 
                className="bg-gradient-primary shadow-lg rounded-2xl cursor-pointer hover:shadow-xl transition-shadow" 
                onClick={() => setActiveTab("bill")}
              >
                <CardContent className="p-6 text-center">
                  <Receipt className="mx-auto mb-3 text-primary-foreground" size={24} />
                  <p className="text-lg font-semibold text-primary-foreground">New Bill</p>
                </CardContent>
              </Card>
              
              <Card 
                className="bg-gradient-accent shadow-lg rounded-2xl cursor-pointer hover:shadow-xl transition-shadow"
                onClick={() => setActiveTab("reports")}
              >
                <CardContent className="p-6 text-center">
                  <BarChart3 className="mx-auto mb-3 text-primary-foreground" size={24} />
                  <p className="text-lg font-semibold text-primary-foreground">Reports</p>
                </CardContent>
              </Card>
              
              <Card 
                className="bg-gradient-secondary shadow-lg rounded-2xl cursor-pointer hover:shadow-xl transition-shadow"
                onClick={() => userRole === 'owner' ? setActiveTab("menu") : null}
              >
                <CardContent className={`p-6 text-center ${userRole === 'viewer' ? 'opacity-50' : ''}`}>
                  <Menu className="mx-auto mb-3 text-primary-foreground" size={24} />
                  <p className="text-lg font-semibold text-primary-foreground">
                    Menu Management {userRole === 'viewer' && '(View Only)'}
                  </p>
                </CardContent>
              </Card>

              {/* Item-wise Analytics Dashboard */}
              {!privacyMode && itemSalesData.length > 0 && (
                <Card className="bg-card shadow-lg rounded-2xl">
                  <CardHeader>
                    <CardTitle className="flex items-center text-foreground">
                      <TrendingUp className="mr-2" size={20} />
                      Top Selling Items (30 Days)
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {itemSalesData.slice(0, 5).map((item, index) => (
                        <div key={item.item_name} className="flex justify-between items-center">
                          <div>
                            <p className="font-medium text-foreground">{item.item_name}</p>
                            <p className="text-sm text-muted-foreground">
                              {item.total_quantity} sold • {item.order_count} orders
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold text-foreground">₹{item.total_revenue}</p>
                            <Badge variant={index < 3 ? "default" : "secondary"}>
                              #{index + 1}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
              
              <div className="grid grid-cols-2 gap-4">
                <Card className="bg-card shadow-md rounded-2xl">
                  <CardContent className="p-4 text-center">
                    <p className="text-sm text-muted-foreground">Today's Orders</p>
                    <p className="text-2xl font-bold text-foreground">{todayOrders.length}</p>
                  </CardContent>
                </Card>
                
                <Card className="bg-card shadow-md rounded-2xl">
                  <CardContent className="p-4 text-center">
                    <p className="text-sm text-muted-foreground">Total Revenue</p>
                    <p className="text-2xl font-bold text-foreground">
                      {privacyMode ? "****" : `₹${orders.reduce((sum, order) => sum + order.total, 0)}`}
                    </p>
                  </CardContent>
                </Card>

                <Card className="bg-card shadow-md rounded-2xl">
                  <CardContent className="p-4 text-center">
                    <p className="text-sm text-muted-foreground">Weekly Sales</p>
                    <p className="text-2xl font-bold text-foreground">
                      {privacyMode ? "****" : `₹${weekRevenue.toFixed(2)}`}
                    </p>
                  </CardContent>
                </Card>

                <Card className="bg-card shadow-md rounded-2xl">
                  <CardContent className="p-4 text-center">
                    <p className="text-sm text-muted-foreground">Monthly Sales</p>
                    <p className="text-2xl font-bold text-foreground">
                      {privacyMode ? "****" : `₹${monthRevenue.toFixed(2)}`}
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* Billing Screen */}
        <TabsContent value="bill" className="mt-2">
          <div className="space-y-4">
            {/* Order type selector */}
            <div className="flex gap-2 bg-card p-1 rounded-2xl shadow-sm">
              {tableCount > 0 && (
                <Button
                  variant={orderType === 'dine_in' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => { setOrderType('dine_in'); }}
                  className="flex-1 h-10 rounded-xl"
                >
                  Dine-in
                </Button>
              )}
              {tableCount === 0 && (
                <div className="flex-1 text-center text-xs text-muted-foreground py-2 px-3">
                  Enable tables in Settings to use Dine-in
                </div>
              )}
              <Button
                variant={orderType === 'parcel' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => { setOrderType('parcel'); setActiveTable(null); setCart([]); }}
                className="flex-1 h-10 rounded-xl"
              >
                Parcel
              </Button>
            </div>

            {/* Tables view (dine-in) */}
            {orderType === 'dine_in' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-foreground">
                    {activeTable ? `Active: ${activeTable.label}` : 'Select a table'}
                  </h3>
                  {activeTable && (
                    <div className="flex gap-2">
                      {(activeTable.status === 'occupied' || activeTable.status === 'billed') && userRole !== 'viewer' && (
                        <Button size="sm" variant="ghost" className="rounded-xl text-destructive hover:text-destructive" onClick={handleReleaseTable}>
                          Release table
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" className="rounded-xl" onClick={() => { setActiveTable(null); setCart([]); }}>
                        Change table
                      </Button>
                    </div>
                  )}
                </div>
                <TableGrid
                  tables={tables}
                  activeTableId={activeTable?.id}
                  onSelect={handleSelectTable}
                />
              </div>
            )}

            {(orderType !== 'dine_in' || activeTable) && (
            <>
            {orderType === 'dine_in' && activeTable && (
              <div className="text-sm font-medium text-foreground bg-muted rounded-xl px-3 py-2">
                Ordering for: {activeTable.label}
                {activeTable.status === 'billed' && <span className="ml-2 text-info">(billed)</span>}
              </div>
            )}
            <div className="sticky top-0 z-10 bg-gradient-surface pt-1 pb-2 -mx-1 px-1 space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-3 text-muted-foreground" size={20} />
                <Input
                  placeholder="Search items..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 h-11 rounded-2xl border-border"
                />
              </div>
              <PopularItems
                orders={orders}
                menuItems={menuItems}
                onPick={addToCart}
                hidden={privacyMode || !!searchTerm}
              />
              {groupedItems.length > 1 && (
                <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1 scrollbar-none">
                  {groupedItems.map(g => (
                    <button
                      key={g.name}
                      onClick={() => {
                        document.getElementById(`cat-${slugify(g.name)}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="shrink-0 px-3 h-8 rounded-full bg-muted hover:bg-accent text-foreground text-xs font-medium whitespace-nowrap border border-border"
                    >
                      {g.name} <span className="text-muted-foreground">({g.items.length})</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            
            {menuItems.length === 0 ? (
              <Card className="rounded-2xl shadow-md">
                <CardContent className="p-6 text-center space-y-3">
                  <p className="text-muted-foreground">No menu items yet.</p>
                  {userRole === 'owner' && (
                    <Button onClick={() => setActiveTab('menu')} className="rounded-xl">
                      <Menu className="mr-2 h-4 w-4" /> Go to Menu
                    </Button>
                  )}
                </CardContent>
              </Card>
            ) : filteredItems.length === 0 ? (
              <Card className="rounded-2xl shadow-md">
                <CardContent className="p-6 text-center text-muted-foreground">
                  No items match your search.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-5">
                {groupedItems.map(group => (
                  <section key={group.name} id={`cat-${slugify(group.name)}`} className="scroll-mt-32">
                    <div className="flex items-baseline justify-between mb-2 px-1">
                      <h3 className="font-bold text-foreground text-base">{group.name}</h3>
                      <span className="text-xs text-muted-foreground">{group.items.length} item{group.items.length === 1 ? '' : 's'}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {group.items.map((item) => (
                        <Card key={item.id} className="rounded-2xl overflow-hidden shadow-md">
                          <CardContent className="p-3">
                            <img
                              src={item.image}
                              alt={item.name}
                              className="w-full h-24 object-cover rounded-xl mb-2"
                            />
                            <h3 className="font-semibold text-sm mb-1 text-foreground">{item.name}</h3>
                            <p className="text-muted-foreground text-sm mb-2">
                              ₹{item.price}
                              {settings.gstInclusive && settings.taxRate > 0 && (
                                <span className="text-xs ml-1">(incl. GST)</span>
                              )}
                            </p>
                            <Button
                              size="sm"
                              onClick={() => addToCart(item)}
                              className="w-full h-10 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl"
                            >
                              <Plus size={16} className="mr-1" />
                              Add
                            </Button>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}

            {/* Cart */}
            {cart.length > 0 && (
              <Card className="rounded-2xl shadow-lg bg-card">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-lg flex items-center text-foreground">
                      <ShoppingCart className="mr-2" size={20} />
                      Cart
                      {orderType === 'dine_in' && activeTable && (
                        <span className="ml-2 text-sm font-medium text-muted-foreground">
                          • {activeTable.label || `Table ${activeTable.table_number}`}
                        </span>
                      )}
                    </h3>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={clearCart}
                      className="rounded-xl"
                    >
                      <Trash2 size={16} />
                    </Button>
                  </div>
                  
                  <div className="space-y-2 mb-4">
                    {cart.map((item) => (
                      <div key={item.id} className="flex items-center justify-between p-2 bg-muted rounded-xl">
                        <div className="flex-1">
                          <p className="font-medium text-sm text-foreground">{item.name}</p>
                          <p className="text-muted-foreground text-xs">₹{item.price} each</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => removeFromCart(item.id)}
                            className="h-8 w-8 rounded-full p-0"
                          >
                            <Minus size={12} />
                          </Button>
                          <span className="font-medium text-foreground w-6 text-center">{item.quantity}</span>
                          <Button
                            size="sm"
                            onClick={() => addToCart(item)}
                            className="h-8 w-8 rounded-full p-0 bg-primary hover:bg-primary/90"
                          >
                            <Plus size={12} />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                  
                  <div className="border-t pt-3">
                    <div className="space-y-2 mb-4">
                      <div className="flex justify-between">
                        <span className="text-foreground">Subtotal:</span>
                        <span className="text-foreground">₹{getSubtotal().toFixed(2)}</span>
                      </div>
                      {settings.taxRate > 0 && (
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">
                            GST ({settings.taxRate}%{settings.gstInclusive ? " incl." : " extra"}):
                          </span>
                          <span className="text-muted-foreground">₹{getGSTAmount().toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center border-t pt-2">
                        <span className="font-bold text-lg text-foreground">Total:</span>
                        <span className="font-bold text-lg text-foreground">₹{getTotalPrice().toFixed(2)}</span>
                      </div>
                    </div>
                    
                    <Button
                      onClick={generateBill}
                      disabled={userRole === 'viewer'}
                      className="w-full h-12 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-base font-semibold"
                    >
                      <Receipt size={18} className="mr-2" />
                      Generate Bill
                    </Button>
                    <p className="text-[11px] text-muted-foreground text-center mt-2">
                      Bill prints automatically. Record payment now or later from Orders.
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}
            </>
            )}
          </div>
        </TabsContent>

        {/* Reports Screen */}
        <TabsContent value="reports" className="mt-2">
          <ReportsSection 
            orders={orders} 
            settings={settings} 
            generateDailyReport={generateDailyReport}
            generateMonthlyReport={generateMonthlyReport}
          />
        </TabsContent>

        {/* Menu Management */}
        <TabsContent value="menu" className="mt-2">
          <div className="space-y-4">
            {userRole === 'viewer' && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                <p className="text-blue-700 text-sm">
                  <span className="font-medium">View-Only Mode:</span> You can view the menu but cannot make changes.
                </p>
              </div>
            )}
            
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-foreground">Menu Management</h2>
              <Button 
                onClick={loadMenuFromServer}
                disabled={isLoadingData}
                size="sm"
                variant="outline"
                className="rounded-xl"
              >
                <RefreshCw className={`mr-2 h-3 w-3 ${isLoadingData ? 'animate-spin' : ''}`} />
                Reload from Server
              </Button>
            </div>
            
            <MenuManager 
              items={menuItems} 
              onItemsChange={setMenuItems}
              categories={categories}
              onCategoriesChange={handleCategoriesChange}
              readOnly={userRole === 'viewer'}
            />
            
            {userRole === 'owner' && (
              <>
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <p className="text-amber-700 text-sm">
                    <span className="font-medium">Remember:</span> Click "Save Menu" after making changes to save them to the server.
                  </p>
                </div>
                <div className="flex justify-end gap-2">
                  <Button 
                    onClick={loadMenuFromServer}
                    disabled={isLoadingData}
                    size="sm"
                    variant="outline"
                    className="rounded-xl"
                  >
                    <RefreshCw className={`mr-2 h-3 w-3 ${isLoadingData ? 'animate-spin' : ''}`} />
                    Reload
                  </Button>
                  <Button 
                    onClick={saveMenuToServer}
                    disabled={isSavingMenu || isLoadingData}
                    size="sm"
                    className="rounded-xl"
                  >
                    <Save className="mr-2 h-3 w-3" />
                    {isSavingMenu ? "Saving..." : "Save Menu"}
                  </Button>
                </div>
              </>
            )}
          </div>
        </TabsContent>

        {/* Orders History */}
        <TabsContent value="orders" className="mt-2">
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-foreground mb-2">Order History</h2>

            {orders.length > 0 && (
              <div className="space-y-2">
                <div className="flex gap-1 bg-card p-1 rounded-2xl shadow-sm overflow-x-auto">
                  {([
                    ['all', 'All'],
                    ['dine_in', 'Dine-in'],
                    ['parcel', 'Parcel'],
                    ['takeaway', 'Takeaway'],
                  ] as const).map(([val, label]) => (
                    <Button
                      key={val}
                      variant={orderTypeFilter === val ? 'default' : 'ghost'}
                      size="sm"
                      onClick={() => setOrderTypeFilter(val)}
                      className="flex-1 rounded-xl text-xs whitespace-nowrap"
                    >
                      {label}
                    </Button>
                  ))}
                </div>
                <div className="flex gap-1 bg-card p-1 rounded-2xl shadow-sm">
                  {([
                    ['pending', `Pending${(() => { const n = orders.filter(o => o.paymentStatus !== 'paid').length; return n ? ` (${n})` : ''; })()}`],
                    ['paid', 'Paid'],
                    ['all', 'All'],
                  ] as const).map(([val, label]) => {
                    const isPending = val === 'pending';
                    const pendingCount = orders.filter(o => o.paymentStatus !== 'paid').length;
                    const highlight = isPending && pendingCount > 0 && paymentStatusFilter !== 'pending';
                    return (
                      <Button
                        key={val}
                        variant={paymentStatusFilter === val ? 'default' : 'ghost'}
                        size="sm"
                        onClick={() => setPaymentStatusFilter(val as any)}
                        className={`flex-1 rounded-xl text-xs whitespace-nowrap ${highlight ? 'text-destructive font-semibold' : ''}`}
                      >
                        {label}
                      </Button>
                    );
                  })}
                </div>
                <div className="flex justify-end">
                  <Select value={orderSort} onValueChange={(v) => setOrderSort(v as typeof orderSort)}>
                    <SelectTrigger className="w-40 h-9 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="newest">Newest first</SelectItem>
                      <SelectItem value="oldest">Oldest first</SelectItem>
                      <SelectItem value="high">Highest amount</SelectItem>
                      <SelectItem value="low">Lowest amount</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {orders.length === 0 ? (
              <Card className="rounded-2xl shadow-md">
                <CardContent className="p-8 text-center">
                  <ClipboardList className="mx-auto mb-4 text-muted-foreground" size={48} />
                  <p className="text-muted-foreground">No orders yet</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {orders
                  .filter((o) => orderTypeFilter === 'all' ? true : (o.orderType || 'takeaway') === orderTypeFilter)
                  .filter((o) => {
                    const ps = o.paymentStatus || 'pending';
                    if (paymentStatusFilter === 'all') return true;
                    if (paymentStatusFilter === 'paid') return ps === 'paid';
                    return ps !== 'paid';
                  })
                  .slice()
                  .sort((a, b) => {
                    if (orderSort === 'high') return b.total - a.total;
                    if (orderSort === 'low') return a.total - b.total;
                    const ta = new Date(a.timestamp).getTime();
                    const tb = new Date(b.timestamp).getTime();
                    return orderSort === 'oldest' ? ta - tb : tb - ta;
                  })
                  .map((order) => {
                  const isEditable = order.serverId && editableOrders.has(order.serverId);
                  const ps = order.paymentStatus || 'pending';
                  const psStyle = ps === 'paid'
                    ? 'bg-success text-success-foreground'
                    : 'bg-destructive text-destructive-foreground';
                  const cardClass = ps === 'paid'
                    ? 'rounded-2xl shadow-md'
                    : 'rounded-2xl shadow-md border-l-4 border-l-destructive bg-destructive/5';
                  return (
                    <Card key={order.id} className={cardClass}>
                      <CardContent className="p-4">
                        <div className="flex justify-between items-center mb-2 gap-2">
                          <h3 className="font-semibold text-foreground truncate">Order #{order.id}</h3>
                          <div className="flex items-center gap-1 shrink-0">
                            {order.orderType && (
                              <Badge variant="outline" className="text-[10px] capitalize">
                                {order.orderType === 'dine_in'
                                  ? (order.tableLabel || (order.tableNumber ? `T${order.tableNumber}` : 'Dine-in'))
                                  : order.orderType}
                              </Badge>
                            )}
                            <span className={`text-xs ${psStyle} px-2 py-0.5 rounded-full capitalize`}>
                              {ps}
                            </span>
                          </div>
                        </div>
                        
                        <div className="text-sm text-muted-foreground mb-2 flex justify-between items-center">
                          <span>{new Date(order.timestamp).toLocaleDateString()} {new Date(order.timestamp).toLocaleTimeString()}</span>
                          <div className="flex gap-2">
                            {order.serverId && userRole === 'owner' && (
                              <Button
                                size="sm"
                                variant={isEditable ? "outline" : "ghost"}
                                onClick={() => {
                                  if (isEditable) {
                                    setOrderEditDialog({
                                      isOpen: true,
                                      order: {
                                        id: order.serverId!,
                                        order_number: order.id,
                                        payment_method: order.paymentMethod,
                                        total_amount: order.total
                                      }
                                    });
                                  } else {
                                    toast({
                                      title: "Cannot edit order",
                                      description: "Edit time window has expired",
                                      variant: "destructive"
                                    });
                                  }
                                }}
                                className="rounded-xl"
                                disabled={!isEditable}
                              >
                                {isEditable ? (
                                  <Pencil size={14} className="mr-1" />
                                ) : (
                                  <Lock size={14} className="mr-1" />
                                )}
                                {isEditable ? "Edit" : "Locked"}
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setReceiptPreview({ isOpen: true, order })}
                              className="rounded-xl"
                            >
                              <Receipt size={14} className="mr-1" />
                              Print
                            </Button>
                            {ps !== 'paid' && order.serverId && userRole !== 'viewer' && (
                              <Button
                                size="sm"
                                onClick={() => setRecordPaymentDialog({
                                  open: true,
                                  order: {
                                    id: order.serverId!,
                                    order_number: order.id,
                                    total_amount: order.total,
                                    amount_paid: order.amountPaid || 0,
                                    order_type: order.orderType,
                                    table_number: order.tableNumber,
                                  },
                                })}
                                className="rounded-xl bg-success hover:bg-success/90 text-success-foreground"
                              >
                                Record Payment
                              </Button>
                            )}
                          </div>
                        </div>
                        
                        <div className="space-y-1 mb-3">
                          {order.items.map((item) => (
                            <div key={item.id} className="flex justify-between text-sm">
                              <span className="text-foreground">{item.name} x{item.quantity}</span>
                              <span className="text-foreground">₹{item.price * item.quantity}</span>
                            </div>
                          ))}
                        </div>
                        
                        <div className="flex justify-between items-center border-t pt-2">
                          <span className="font-semibold text-foreground">Total: ₹{order.total.toFixed(2)}</span>
                          {ps === 'paid' ? (
                            <span className="text-sm text-muted-foreground capitalize">{order.paymentMethod}</span>
                          ) : (
                            <span className="text-sm text-warning font-medium">
                              Paid ₹{(order.amountPaid || 0).toFixed(2)} / ₹{order.total.toFixed(2)}
                            </span>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </TabsContent>

        {/* Settings */}
        <TabsContent value="settings" className="mt-2">
          <div className="space-y-4">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-foreground">Settings</h2>
              <Button variant="outline" size="sm" onClick={handleLogout} className="rounded-xl">
                <LogOut className="mr-2 h-4 w-4" />
                Logout
              </Button>
            </div>
            
            <Card className="rounded-2xl shadow-md">
              <CardHeader>
                <div className="flex justify-between items-center">
                  <CardTitle className="flex items-center text-foreground">
                    <Store className="mr-2 h-5 w-5" />
                    Restaurant Information
                  </CardTitle>
                  <Button 
                    onClick={saveSettingsToServer}
                    disabled={isSavingSettings || isLoadingData}
                    size="sm"
                    className="rounded-xl"
                  >
                    <Save className="mr-2 h-4 w-4" />
                    {isSavingSettings ? "Saving..." : "Save"}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label className="text-sm text-muted-foreground">Restaurant Name</Label>
                  <Input 
                    value={settings.name}
                    onChange={(e) => handleSettingsChange('name', e.target.value)}
                    placeholder="My Restaurant" 
                    className="rounded-xl" 
                  />
                </div>
                <div>
                  <Label className="text-sm text-muted-foreground flex items-center">
                    <MapPin className="mr-1 h-3 w-3" />
                    Address
                  </Label>
                  <Input 
                    value={settings.address}
                    onChange={(e) => handleSettingsChange('address', e.target.value)}
                    placeholder="Restaurant Address" 
                    className="rounded-xl" 
                  />
                </div>
                <div>
                  <Label className="text-sm text-muted-foreground flex items-center">
                    <Phone className="mr-1 h-3 w-3" />
                    Phone
                  </Label>
                  <Input 
                    value={settings.phone}
                    onChange={(e) => handleSettingsChange('phone', e.target.value)}
                    placeholder="+91 12345 67890" 
                    className="rounded-xl" 
                  />
                </div>
                <div>
                  <Label className="text-sm text-muted-foreground flex items-center">
                    <Mail className="mr-1 h-3 w-3" />
                    Email
                  </Label>
                  <Input 
                    value={settings.email}
                    onChange={(e) => handleSettingsChange('email', e.target.value)}
                    placeholder="info@restaurant.com" 
                    className="rounded-xl" 
                  />
                </div>
                <div>
                  <Label className="text-sm text-muted-foreground flex items-center">
                    <Hash className="mr-1 h-3 w-3" />
                    FSSAI Number (Optional)
                  </Label>
                  <Input 
                    value={settings.fssaiNumber || ""}
                    onChange={(e) => handleSettingsChange('fssaiNumber', e.target.value)}
                    placeholder="Enter FSSAI license number" 
                    className="rounded-xl" 
                  />
                </div>
              </CardContent>
            </Card>

            {/* Table Management (owner only) */}
            {userRole === 'owner' && (
              <Card className="rounded-2xl shadow-md">
                <CardHeader>
                  <CardTitle className="flex items-center text-foreground">
                    <ClipboardList className="mr-2 h-5 w-5" />
                    Table Management
                  </CardTitle>
                  <CardDescription>
                    Set 0 to disable Dine-in. Maximum 10 tables.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <Label className="text-sm text-muted-foreground">Number of tables (0–10)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={10}
                      value={tableCountInput}
                      onChange={(e) => setTableCountInput(Math.max(0, Math.min(10, parseInt(e.target.value || '0', 10))))}
                      className="rounded-xl"
                    />
                  </div>
                  <Button
                    onClick={saveTableCount}
                    disabled={isSavingTableCount || tableCountInput === tableCount}
                    className="rounded-xl w-full"
                  >
                    <Save className="mr-2 h-4 w-4" />
                    {isSavingTableCount ? 'Saving...' : 'Save Tables'}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Currently active: <span className="font-medium text-foreground">{tableCount}</span> table{tableCount === 1 ? '' : 's'}.
                  </p>

                  {tables.length > 0 && (
                    <div className="pt-2 border-t space-y-2">
                      <Label className="text-sm text-muted-foreground">Table names</Label>
                      <div className="space-y-2">
                        {tables.map((t) => {
                          const display = t.label || `Table ${t.table_number}`;
                          return (
                            <div key={t.id} className="flex items-center justify-between gap-2 p-2 bg-muted rounded-xl">
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{display}</p>
                                <p className="text-xs text-muted-foreground">Table #{t.table_number}</p>
                              </div>
                              <Button
                                size="sm"
                                variant="outline"
                                className="rounded-xl shrink-0"
                                onClick={() => setRenameDialog({ open: true, table: t })}
                              >
                                <Pencil size={14} className="mr-1" />
                                Rename
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* License Information */}
            <Card className="rounded-2xl shadow-md">
              <CardContent className="p-4">
                <h3 className="font-semibold mb-4 text-foreground flex items-center">
                  <Shield className="mr-2 h-5 w-5" />
                  License Information
                </h3>
                <div className="space-y-3">
                  <div>
                    <Label className="text-sm text-muted-foreground">Account</Label>
                    <div className="p-3 bg-muted rounded-xl">
                      <p className="font-medium">{posAccountData?.restaurant_name}</p>
                      <p className="text-sm text-muted-foreground">Mobile: {posAccountData?.mobile_number}</p>
                    </div>
                  </div>
                  <div>
                    <Label className="text-sm text-muted-foreground">License Status</Label>
                    <div className="p-3 bg-muted rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <span>Valid Until</span>
                        <span className="font-medium">
                          {new Date(posAccountData?.license_valid_until).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Expires in</span>
                        <Badge variant={getDaysRemaining() > 30 ? "default" : getDaysRemaining() > 7 ? "secondary" : "destructive"}>
                          {getDaysRemaining()} days
                        </Badge>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl shadow-md">
              <CardContent className="p-4">
                <h3 className="font-semibold mb-4 text-foreground">GST Settings</h3>
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <Label className="text-foreground">GST Rate (%)</Label>
                    <Select
                      value={settings.taxRate?.toString() || "0"}
                      onValueChange={(value) => handleSettingsChange('taxRate', parseFloat(value))}
                    >
                      <SelectTrigger className="w-24 rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">0%</SelectItem>
                        <SelectItem value="5">5%</SelectItem>
                        <SelectItem value="12">12%</SelectItem>
                        <SelectItem value="18">18%</SelectItem>
                        <SelectItem value="28">28%</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <div>
                      <Label className="text-foreground">Price Includes GST</Label>
                      <p className="text-xs text-muted-foreground">
                        {settings.taxRate === 0 
                          ? "Enable GST rate to configure this option"
                          : settings.gstInclusive 
                            ? "GST is included in item prices" 
                            : "GST will be added extra"
                        }
                      </p>
                    </div>
                    <Switch
                      checked={settings.gstInclusive || false}
                      disabled={settings.taxRate === 0}
                      onCheckedChange={(value) => handleSettingsChange('gstInclusive', value)}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl shadow-md">
              <CardContent className="p-4">
                <h3 className="font-semibold mb-4 text-foreground">Print Settings</h3>
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Receipts are optimized for 58mm thermal printers
                  </p>
                  <Button
                    variant="outline"
                    className="w-full rounded-xl"
                    onClick={() => {
                      // Test print functionality
                      const testOrder: Order = {
                        id: "TEST",
                        items: [{ id: "1", name: "Test Item", price: 10, quantity: 1, image: "", category: "Test" }],
                        total: 10,
                        paymentMethod: "cash",
                        timestamp: new Date(),
                        status: "Test"
                      };
                      setReceiptPreview({ isOpen: true, order: testOrder });
                    }}
                  >
                    <Printer className="mr-2" size={16} />
                    Test Print Receipt
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Digital Menu Settings */}
            {posAccountData?.account_id && (
              <DigitalMenuSettings 
                accountId={posAccountData.account_id} 
                restaurantName={posAccountData.restaurant_name}
              />
            )}
          </div>
        </TabsContent>
      </Tabs>

      {receiptPreview.isOpen && receiptPreview.order && (
        <ReceiptPreview
          order={receiptPreview.order}
          settings={settings}
          isOpen={receiptPreview.isOpen}
          onClose={() => setReceiptPreview({ isOpen: false, order: null })}
        />
      )}

      {posAccountData?.account_id && (
        <OrderEditDialog
          open={orderEditDialog.isOpen}
          onOpenChange={(open) => setOrderEditDialog({ isOpen: open, order: orderEditDialog.order })}
          order={orderEditDialog.order}
          accountId={posAccountData.account_id}
          isAdmin={false}
          onSuccess={() => {
            loadServerData();
          }}
        />
      )}

      {posAccountData?.account_id && (
        <RecordPaymentDialog
          open={recordPaymentDialog.open}
          onOpenChange={(o) => setRecordPaymentDialog({ open: o, order: o ? recordPaymentDialog.order : null })}
          accountId={posAccountData.account_id}
          order={recordPaymentDialog.order}
          onSuccess={() => {
            loadServerData();
            loadTables();
          }}
        />
      )}

      <PostBillDialog
        open={!!postBillOrder}
        order={postBillOrder}
        settings={settings}
        onClose={() => setPostBillOrder(null)}
        onRecordPayment={(o) => {
          // Find the latest synced order (with serverId) by order_number
          const synced = orders.find((x) => x.id === o.id);
          if (!synced?.serverId) {
            toast({
              title: 'Saving bill…',
              description: 'Please try again in a moment.',
            });
            return;
          }
          setRecordPaymentDialog({
            open: true,
            order: {
              id: synced.serverId,
              order_number: synced.id,
              total_amount: synced.total,
              amount_paid: synced.amountPaid || 0,
              order_type: synced.orderType,
              table_number: synced.tableNumber,
            },
          });
          setPostBillOrder(null);
        }}
      />

      <RenameTableDialog
        open={renameDialog.open}
        initialLabel={renameDialog.table?.label || ""}
        defaultLabel={renameDialog.table ? `Table ${renameDialog.table.table_number}` : "Table"}
        onClose={() => setRenameDialog({ open: false, table: null })}
        onSave={async (label) => {
          if (renameDialog.table) await handleRenameTable(renameDialog.table, label);
        }}
      />
    </div>
  );
}
