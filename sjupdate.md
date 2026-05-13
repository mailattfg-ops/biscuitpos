# Update Log: Optimizing Supabase Data Fetching
**Date:** May 13, 2026
**File Modified:** `src/pages/Index.tsx`

## 1. Eliminated Request Waterfalls (Parallel Fetching)
**Issue:** Independent data fetching functions (`loadMenuFromServer`, `loadItemSalesData`, `loadTables`, and `get_orders`) were being `await`ed sequentially in `loadServerData`, creating a slow "waterfall" where each request had to wait for the previous one to finish.
**Fix:** Grouped these independent operations into a `Promise.all` block. They now run concurrently, drastically cutting down the total initial load time for the POS app.

## 2. Added Strict Error Handling
**Issue:** The app was silently swallowing native Supabase `error` objects during RPC calls, causing silent UI failures when the network or backend failed.
**Fix:** Added explicit `if (error) throw error;` checks to the following RPC fetches:
- `get_pos_settings`
- `list_menu_items`
- `get_categories`
- `get_item_sales`
- `list_pos_tables`
- `generate_table_bill`
Errors are now properly caught and logged in the console.

## 3. Fixed the N+1 Query Problem for `can_edit_order`
**Issue:** The app iterated over `serverOrders` (which could be 200+ orders) and executed `await supabase.rpc('can_edit_order')` sequentially for each order. This triggered hundreds of individual API requests on page load, freezing the application.
**Fix:** 
- Completely removed the 200+ API calls on page load to respect rate limits.
- **Local Calculation:** Fetched the `order_edit_mode` from `get_admin_settings` exactly **once**. We then mirrored the backend SQL logic locally (`off`, `unlimited`, and `time_limited` with minutes calculation) to populate the `editableSet` instantly on the frontend without altering the Supabase backend.
- **Dynamic Secure Check:** Updated the "Edit" button's `onClick` handler to dynamically execute the secure `supabase.rpc('can_edit_order')` check *only* when the user actually attempts to edit an order. The button automatically grays out orders older than 24 hours to prevent unnecessary clicks.
