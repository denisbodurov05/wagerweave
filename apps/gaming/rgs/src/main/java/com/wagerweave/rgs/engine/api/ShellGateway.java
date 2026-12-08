package com.wagerweave.rgs.engine.api;

import shell.v1.Shell.OpenRequest;
import shell.v1.Shell.PickRequest;
import shell.v1.Shell.QuoteRequest;
import shell.v1.Shell.QuoteResponse;
import shell.v1.Shell.State;

public interface ShellGateway {

    QuoteResponse quote(QuoteRequest request);

    State open(OpenRequest request);

    State pick(PickRequest request);

}
