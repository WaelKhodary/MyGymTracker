import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Supabase project configuration
const SUPABASE_URL = "https://eruhgzzdwadduimbbctb.supabase.co";
const SUPABASE_KEY = "sb_publishable_lqPEW5aV4i6XMS-yFqz5Yg_3_KFH9DG";

// Initialize Supabase client
export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    }
);
