import { createGrpcWebTransport } from '@connectrpc/connect-web';

export function rpcBaseURL() {
  return new URL(import.meta.env.VITE_RPC_BASE_URL || '/rpc', window.location.origin).href;
}

export function gameTransport(path = '') {
  return createGrpcWebTransport({ baseUrl: rpcBaseURL().replace(/\/$/, '') + path });
}
