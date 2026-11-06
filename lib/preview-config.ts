/** Server-only readiness checks. Reports setting names, never credential values. */
export function previewConfiguration(env:Record<string,string|undefined>=process.env){
 const enabled=env.HALODESK_PUBLIC_PREVIEW_ENABLED==='true';
 const ownerEnabled=env.HALODESK_OWNER_PREVIEW_ENABLED==='true';
 const guestWebsiteEnabled=env.HALODESK_GUEST_WEBSITE_PREVIEW_ENABLED==='true';
 const missing:string[]=[];
 if(!env.OPENAI_API_KEY?.trim())missing.push('OPENAI_API_KEY');
 if(!env.DATABASE_URL?.trim())missing.push('DATABASE_URL');
 if(!env.ADMIN_SESSION_SECRET||env.ADMIN_SESSION_SECRET.length<32)missing.push('ADMIN_SESSION_SECRET');
 return {enabled,ownerEnabled,guestWebsiteEnabled,missing,ready:(enabled||ownerEnabled||guestWebsiteEnabled)&&missing.length===0};
}

export function ownerPreviewTestEnabled(env:Record<string,string|undefined>=process.env){
 return env.HALODESK_OWNER_PREVIEW_ENABLED==='true'&&env.HALODESK_OWNER_PREVIEW_TEST_MODE==='true';
}
