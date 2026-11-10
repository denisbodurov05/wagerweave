package com.wagerweave.rgs.audit.api;

import java.util.Map;
import java.util.UUID;
import rgs.v1.Rgs.ListOperatorEventsResponse;

public interface OperatorAudit {

    void record(UUID operator, String action, UUID subject, Map<String, ?> details);

    ListOperatorEventsResponse list(UUID operator, int limit, long beforeEventId);

}
