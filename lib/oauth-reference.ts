export function oauthReference(value:unknown):string{
 return typeof value==='string'&&/^[a-f0-9]{16}$/.test(value)?value:'';
}
