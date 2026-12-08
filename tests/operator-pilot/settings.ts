import { origin } from '../../apps/backoffice/web/e2e/settings';

export const clientUrl = origin(42071);
export const lobbyUrl = origin(42072);
export const mockOperatorUrl = origin(42073);
export const backofficePort = 42074;
export const apiPort = 42075;
export const rgsPort = 42076;
export const tumblePort = 42077;
export const plinkoPort = 42078;

// The bootstrap key belongs to the disposable database and supports reruns against that database.
export const operatorKey = 'operator-pilot-loopback-test-credential';
