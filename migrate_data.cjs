const { createClient } = require('@supabase/supabase-js');

const oldDb = createClient('https://insljgsbzkwvfhoujcrj.supabase.co', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imluc2xqZ3Niemt3dmZob3VqY3JqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1NjM4MjQsImV4cCI6MjA5NDEzOTgyNH0.oSZWdgDqk84c_kATtP4qvwpp7tY-0jhWmZCs9bIHkYE');
const newDb = createClient('https://qetszcjewtdkowiuujzq.supabase.co', 'sb_publishable_nWrjOkHmP1nUDtIx6uh_Ng_tlQ64lur');

async function migrate() {
  console.log("Deleting seed data in new DB to prevent UNIQUE conflicts...");
  const { error: delErr } = await newDb.from('pos_accounts').delete().eq('mobile_number', '8129155621');
  if (delErr) console.error("Warning: could not delete seed pos_accounts:", delErr);
  
  const { error: delAdminErr } = await newDb.from('admin_settings').delete().eq('setting_key', 'order_edit_mode');

  // We must insert in order of foreign key dependencies
  const tables = [
    'pos_accounts',
    'pos_subscriptions',
    'pos_telemetry',
    'pos_settings',
    'pos_categories',
    'pos_menu_items',
    'pos_orders',
    'pos_order_items',
    'pos_viewers',
    'pos_menu_themes',
    'pos_digital_menus',
    'admin_settings'
  ];

  for (const table of tables) {
    console.log(`Migrating ${table}...`);
    // fetch all from old
    const { data: oldData, error: oldErr } = await oldDb.from(table).select('*');
    if (oldErr) {
      console.error(`Error fetching ${table}:`, oldErr);
      continue;
    }
    
    if (!oldData || oldData.length === 0) {
      console.log(`No data in ${table}`);
      continue;
    }
    
    console.log(`Found ${oldData.length} rows in ${table}. Attempting to insert...`);
    
    const { error: newErr } = await newDb.from(table).upsert(oldData);
    
    if (newErr) {
      console.error(`Error inserting ${table}:`, newErr);
    } else {
      console.log(`Successfully migrated ${table}.`);
    }
  }
}

migrate();
