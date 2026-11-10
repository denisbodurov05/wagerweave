package com.wagerweave.rgs.audit.services;

import com.wagerweave.rgs.audit.api.OperatorAudit;
import com.wagerweave.rgs.audit.repositories.OperatorEventRepository;
import io.grpc.Status;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import rgs.v1.Rgs.ListOperatorEventsResponse;
import rgs.v1.Rgs.OperatorEvent;
import tools.jackson.databind.json.JsonMapper;

@Service
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
class OperatorAuditService implements OperatorAudit {

    private final OperatorEventRepository events;

    private final JsonMapper json;

    OperatorAuditService(OperatorEventRepository events, JsonMapper json) {
        this.events = events;
        this.json = json;
    }

    @Override
    public void record(UUID operator, String action, UUID subject, Map<String, ?> details) {
        events.insert(operator, action, subject, json.writeValueAsString(details));
    }

    @Override
    public ListOperatorEventsResponse list(UUID operator, int requestedLimit, long beforeEventId) {
        int limit = requestedLimit == 0 ? 20 : requestedLimit;
        if (limit < 0 || limit > 100 || beforeEventId < 0) {
            throw Status.INVALID_ARGUMENT.withDescription("invalid audit cursor or limit").asRuntimeException();
        }
        List<OperatorEvent> page = events.list(operator, limit + 1, beforeEventId);
        var response = ListOperatorEventsResponse.newBuilder();
        if (page.size() > limit) {
            response.setNextBeforeEventId(page.get(limit - 1).getId());
            page = page.subList(0, limit);
        }
        return response.addAllEvents(page).build();
    }

}
