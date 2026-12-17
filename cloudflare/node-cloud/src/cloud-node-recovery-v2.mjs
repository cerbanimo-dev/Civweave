import { CivweaveCloudNode as BaseCloudNode } from './cloud-node-recovery-v1.mjs';
import { PassportAccountService } from '../../account-edge/src/hub-passport-account-v1.mjs';

const clean = (value, max = 4000) => String(value ?? '').trim().slice(0, max);
const HEADERS = Object.freeze({ 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type, x-civweave-node-id', 'access-control-max-age': '86400' });
function nodeIdFor(request) { const url = new URL(request.url); return clean(request.headers.get('x-civweave-node-id') || url.searchParams.get('nodeId'), 180).toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, ''); }
function response(payload, status = 200) { return Response.json(payload, { status, headers: HEADERS }); }

export class CivweaveCloudNode extends BaseCloudNode {
  passportAccountService() { return new PassportAccountService(this.state, this.env, { vaultSecret: () => this.recoveryVaultSecret() }); }
  async passportAccount(request, nodeId) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/account/')) return new Response(null, { status: 204, headers: HEADERS });
    if (request.method !== 'POST') return null;
    const input = await request.json().catch(() => ({})), service = this.passportAccountService();
    try {
      if (url.pathname === '/api/account/passport-account/ensure') { await this.verifyMemberLogin(nodeId, clean(input.userId, 180), clean(input.credential, 400)); return response(await service.ensureAccount(nodeId, input)); }
      if (url.pathname === '/api/account/passkey/register/begin') { await this.verifyMemberLogin(nodeId, clean(input.userId, 180), clean(input.credential, 400)); return response(await service.beginPassportRegistration(input)); }
      if (url.pathname === '/api/account/passkey/register/finish') return response(await service.finishPassportRegistration(input));
      if (url.pathname === '/api/account/passkey/login/begin') return response(await service.beginLogin(input));
      if (url.pathname === '/api/account/passkey/login/finish') return response(await service.finishLogin(input));
      if (url.pathname === '/api/account/recovery-email/begin') { await this.verifyMemberLogin(nodeId, clean(input.userId, 180), clean(input.credential, 400)); return response(await service.beginRecoveryEmail(input)); }
      if (url.pathname === '/api/account/recovery-email/verify') { await this.verifyMemberLogin(nodeId, clean(input.userId, 180), clean(input.credential, 400)); return response(await service.verifyRecoveryEmail(nodeId, input)); }
      // Explicit operator opt-in until clients, rate limiting and account reconciliation are validated.
      if (url.pathname.startsWith('/api/account/passport-device/')) {
        if (this.env?.CIVWEAVE_PASSPORT_DEVICE_PILOT !== '1') return response({ok:false,error:'Passport device pilot is disabled'},404);
        const action=url.pathname.slice('/api/account/passport-device/'.length);
        const auth={'create':'pair-create','approve':'pair-approve','inspect':'pair-inspect','cancel':'pair-cancel','list':'pair-list','revoke':'pair-revoke'};
        if(action.endsWith('/begin')&&Object.hasOwn(auth,action.slice(0,-6)))return response(await service.beginPairingAuthorization(input,auth[action.slice(0,-6)]));
        if(action==='create/finish')return response(await service.createDevicePairing(input));
        if(action==='approve/finish')return response(await service.approveDevicePairing(input));
        if(action==='inspect/finish')return response(await service.inspectDevicePairing(input));
        if(action==='cancel/finish')return response(await service.cancelDevicePairing(input));
        if(action==='list/finish')return response(await service.listPairedDevices(input));
        if(action==='revoke/finish')return response(await service.revokePairedDevice(input));
        if(action==='claim')return response(await service.pairing.claim(input.code,input.passportId,input.publicKey,input.signature));
        if(action==='receiving-challenge')return response(await service.pairing.receivingChallenge(input.code));
        if(action==='redeem')return response(await service.pairing.redeem(input.code,input.signature));
        if(action==='authenticate/begin')return response(await service.pairing.beginDeviceAuth(input.deviceId));
        if(action==='authenticate/finish'){
          const verified=await service.pairing.finishDeviceAuth(input.deviceId,input.challengeId,input.signature);
          // A browser receives only a status, not a transferable identity assertion or a Guild login credential.
          return response({ok:true,deviceId:verified.deviceId,verifiedAt:verified.verifiedAt,scope:verified.scope});
        }
        return response({ok:false,error:'Unknown Passport device operation'},404);
      }
      if (url.pathname === '/api/account/passport-link/begin') return response(await service.beginPassportLink(nodeId, input));
      if (url.pathname === '/api/account/passport-link/authenticate') return response(await service.authenticatePassportLink(input));
      if (url.pathname === '/api/account/passport-link/finish') return response(await service.finishPassportLink(input));
      return null;
    } catch (error) { return response({ ok: false, error: String(error?.message || error) }, Number.isSafeInteger(error?.status) ? error.status : 500); }
  }
  async fetch(request) {
    const url = new URL(request.url), nodeId = nodeIdFor(request);
    if (nodeId && (url.pathname.startsWith('/api/account/passport-') || url.pathname.startsWith('/api/account/passkey/') || url.pathname.startsWith('/api/account/recovery-email/'))) { const handled = await this.passportAccount(request, nodeId); if (handled) return handled; }
    return super.fetch(request);
  }
}
