import {createHash} from 'node:crypto';
import type {BookingValues} from './booking';
function secret(){const key=process.env.ADMIN_SESSION_SECRET;if(!key||key.length<32)throw new Error('Missing session secret');return createHash('sha256').update('booking-confirmation:').update(key).digest();}

export async function bookingIntent(businessId:string,session:string,values:BookingValues){
 const {SignJWT}=await import('jose');
 return new SignJWT({role:'booking_confirmation',businessId,session,values}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('5m').sign(secret());
}

export async function confirmedBooking(token:string,businessId:string,session:string):Promise<BookingValues|null>{
 try{
  const {jwtVerify}=await import('jose');
  const {payload}=await jwtVerify(token,secret(),{algorithms:['HS256']});
  if(payload.role!=='booking_confirmation'||payload.businessId!==businessId||payload.session!==session||!payload.values||typeof payload.values!=='object')return null;
  return payload.values as BookingValues;
 }catch{return null;}
}
