import {afterEach,describe,it,expect,vi} from 'vitest';
import {OAuthDiagnosticError,reportOAuthFailure,safeSqlState} from '@/lib/oauth-diagnostics';
import {oauthReference} from '@/lib/oauth-reference';
afterEach(()=>vi.restoreAllMocks());
describe('private OAuth failure diagnostics',()=>{
 it('reports numeric provider status and a public reference without raw provider data',()=>{
  const log=vi.spyOn(console,'error').mockImplementation(()=>{});
  const secrets='client_secret=DO_NOT_LOG_SECRET access_token=DO_NOT_LOG_TOKEN code=DO_NOT_LOG_CODE owner@example.com';
  const error=new OAuthDiagnosticError(secrets,422,'FACEBOOK_PERMISSION_REQUIRED',{providerCode:100,providerSubcode:36007,httpStatus:400});
  Object.assign(error,{response:{message:secrets},url:'https://graph.facebook.com/?'+secrets});
  const ref=reportOAuthFailure('facebook','token_exchange',error);
  expect(oauthReference(ref)).toBe(ref);expect(log).toHaveBeenCalledTimes(1);
  const event=JSON.parse(log.mock.calls[0][1]);
  expect(event).toEqual({event:'halodesk.oauth.failure',provider:'facebook',reference:ref,stage:'token_exchange',code:'FACEBOOK_PERMISSION_REQUIRED',providerCode:100,providerSubcode:36007,httpStatus:400});
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/DO_NOT_LOG|owner@example/);
 });
 it('reports only an allowlisted SQLSTATE from a database error',()=>{
  const log=vi.spyOn(console,'error').mockImplementation(()=>{});
  const error=Object.assign(new Error('postgres://private-user:private-password@private-host/db'),{code:'42P01',detail:'private-email@example.com',query:'SELECT user_data'});
  const ref=reportOAuthFailure('facebook','account',error);
  expect(JSON.parse(log.mock.calls[0][1])).toEqual({event:'halodesk.oauth.failure',provider:'facebook',reference:ref,stage:'account',code:'UNEXPECTED',sqlState:'42P01'});
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/postgres:|private-|SELECT/);
  expect(safeSqlState({code:'DO_NOT_LOG_SECRET'})).toBeUndefined();
 });
 it('never includes invalid numeric detail or unrecognized token-type values',()=>{
  const log=vi.spyOn(console,'error').mockImplementation(()=>{});
  reportOAuthFailure('facebook','identity',new OAuthDiagnosticError('DO_NOT_LOG',401,'FACEBOOK_IDENTITY_INVALID',{providerCode:NaN,providerSubcode:-1,httpStatus:9999,identityCheck:'token_type',tokenType:'DO_NOT_LOG_TOKEN'}));
  const event=JSON.parse(log.mock.calls[0][1]);
  expect(event).toMatchObject({stage:'identity',identityCheck:'token_type',tokenType:'OTHER'});
  expect(event).not.toHaveProperty('providerCode');expect(event).not.toHaveProperty('providerSubcode');expect(event).not.toHaveProperty('httpStatus');
  expect(JSON.stringify(log.mock.calls)).not.toContain('DO_NOT_LOG');
 });
 it('uses distinct references without logging unknown exception contents',()=>{
  const log=vi.spyOn(console,'error').mockImplementation(()=>{});
  const first=reportOAuthFailure('google','google_verification',new Error('DO_NOT_LOG_CODE'));
  const second=reportOAuthFailure('google','session',{token:'DO_NOT_LOG_TOKEN',stack:'DO_NOT_LOG_STACK'});
  expect(first).not.toBe(second);expect(JSON.stringify(log.mock.calls)).not.toContain('DO_NOT_LOG');
 });
 it('keeps Google token errors useful without logging an arbitrary provider message',()=>{
  const log=vi.spyOn(console,'error').mockImplementation(()=>{});
  reportOAuthFailure('google','token_exchange',new OAuthDiagnosticError('DO_NOT_LOG_SECRET',401,'GOOGLE_EXCHANGE_REJECTED',{providerError:'invalid_client',httpStatus:401}));
  expect(JSON.parse(log.mock.calls[0][1])).toMatchObject({provider:'google',code:'GOOGLE_EXCHANGE_REJECTED',providerError:'invalid_client',httpStatus:401});
  reportOAuthFailure('google','token_exchange',new OAuthDiagnosticError('DO_NOT_LOG_TOKEN',401,'GOOGLE_EXCHANGE_REJECTED',{providerError:'DO_NOT_LOG_EMAIL_OR_CODE'}));
  expect(JSON.parse(log.mock.calls[1][1])).not.toHaveProperty('providerError');
  expect(JSON.stringify(log.mock.calls)).not.toContain('DO_NOT_LOG');
 });
 it('renders only a bounded hexadecimal reference from URL parameters',()=>{
  expect(oauthReference('0123456789abcdef')).toBe('0123456789abcdef');
  for(const value of [undefined,null,123,'','<script>alert(1)</script>','https://attacker.test','0123456789abcdefextra',['0123456789abcdef']])expect(oauthReference(value)).toBe('');
 });
});
