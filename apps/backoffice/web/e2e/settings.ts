export const backofficePort = 41971;
export const apiPort = 41972;
export const rgsPort = 41973;
export const tumblePort = 41974;
export const shellPort = 41975;

export const origin = (port: number) => 'http://127.0.0.1:' + port;

// This account belongs to the disposable loopback Backoffice server.
export const staffUsername = 'backoffice-test';
export const staffPassword = 'backoffice-test-password';
export const staffPasswordHash = '$2y$04$v.qpEcTBjb5oQAfGXjAm6.MggM1dcd3mN7ig4v7IQP.crRP3etKku';
