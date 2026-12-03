import { fromJson, type DescMessage, type JsonValue, type MessageShape } from '@bufbuild/protobuf';
import {
  GetOperatorRoundResponseSchema,
  ListOffersResponseSchema,
  ListOperatorEventsResponseSchema,
  ListOperatorRoundsResponseSchema,
} from '@wagerweave/contracts/rgs';

export const sessionExpired = 'wagerweave:staff-session-expired';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface Staff {
  username: string;
}

export interface Operator {
  id: string;
  key: string;
  seamlessWallet: boolean;
  enabledOffers: number;
}

export interface Overview {
  operators: number;
  enabledOffers: number;
  roundsLastDay: number;
  pendingRounds: number;
}

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`/api/backoffice${path}`, { ...init, cache: 'no-store' });
  if (response.ok) return response;

  if (response.status === 401 && !['/session', '/csrf', '/login'].includes(path)) {
    window.dispatchEvent(new Event(sessionExpired));
  }
  const problem = response.headers.get('content-type')?.includes('application/problem+json')
    ? ((await response.json().catch(() => undefined)) as { detail?: string } | undefined)
    : undefined;
  const message =
    problem?.detail ||
    (response.status === 404
      ? 'This record could not be found.'
      : `The backoffice API returned HTTP ${response.status}.`);
  throw new ApiError(response.status, message);
}

export async function read<T>(path: string, signal?: AbortSignal): Promise<T> {
  return (await request(path, { signal })).json() as Promise<T>;
}

async function postWithCsrf(path: string, body?: URLSearchParams) {
  const csrf = await read<{ token: string; headerName: string }>('/csrf');
  await request(path, { method: 'POST', headers: { [csrf.headerName]: csrf.token }, body });
}

export async function signIn(username: string, password: string) {
  await postWithCsrf('/login', new URLSearchParams({ username, password }));
  return read<Staff>('/session');
}

export function signOut() {
  return postWithCsrf('/logout');
}

function readProto<T extends DescMessage>(schema: T) {
  return async (path: string, signal?: AbortSignal): Promise<MessageShape<T>> =>
    fromJson(schema, await read<JsonValue>(path, signal));
}

export const readOffers = readProto(ListOffersResponseSchema);
export const readRounds = readProto(ListOperatorRoundsResponseSchema);
export const readEvents = readProto(ListOperatorEventsResponseSchema);

export async function readRound(path: string, signal?: AbortSignal) {
  const { operator, detail } = await read<{ operator: Operator; detail: JsonValue }>(path, signal);
  return { operator, detail: fromJson(GetOperatorRoundResponseSchema, detail) };
}

export const readOperators = read<Operator[]>;
export const readOverview = read<Overview>;
