// This diagnostic reads only schema metadata, never customer/account rows.
const tables=['owner_users','owner_oauth_identities','facebook_oauth_transactions','owner_facebook_connections','owner_facebook_pages','facebook_deauth_receipts','business_memberships','business_channels','owner_trial_workspaces','google_oauth_transactions'];
const columns:Record<string,string[]>={
 owner_users:['id','email','display_name','password_hash','token_version','active','force_password_change'],
 owner_oauth_identities:['id','owner_user_id','provider','provider_subject','last_login_at','revoked_at'],
 facebook_oauth_transactions:['state_hash','browser_hash','intent','owner_user_id','owner_token_version','source_hint','expires_at','business_id','channel_provider'],
 owner_facebook_connections:['scopes'],
};
export async function inspectFacebookSchema(sql:any){
 const foundTables=await sql`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name=ANY(${tables}::text[])`;
 const foundColumns=await sql`SELECT table_name,column_name,is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name=ANY(${Object.keys(columns)}::text[])`;
 const tableSet=new Set(foundTables.map((r:any)=>r.table_name));
 const missingTables=tables.filter(name=>!tableSet.has(name));
 const missingColumns=Object.entries(columns).flatMap(([table,names])=>names.filter(name=>!foundColumns.some((r:any)=>r.table_name===table&&r.column_name===name)).map(name=>table+'.'+name));
 const nonNullable=['email','password_hash'].filter(name=>!foundColumns.some((r:any)=>r.table_name==='owner_users'&&r.column_name===name&&r.is_nullable==='YES')).map(name=>'owner_users.'+name);
 return {ready:!missingTables.length&&!missingColumns.length&&!nonNullable.length,missingTables,missingColumns,nonNullable};
}
