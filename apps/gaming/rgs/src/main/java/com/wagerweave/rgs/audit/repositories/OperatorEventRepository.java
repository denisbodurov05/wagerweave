package com.wagerweave.rgs.audit.repositories;

import com.google.protobuf.InvalidProtocolBufferException;
import com.google.protobuf.Struct;
import com.google.protobuf.util.JsonFormat;
import com.wagerweave.rgs.ProtoTime;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import rgs.v1.Rgs.OperatorEvent;

@Repository
@ConditionalOnProperty(name = "rgs.mode", havingValue = "sandbox")
public class OperatorEventRepository {

    private final JdbcClient db;

    public OperatorEventRepository(JdbcClient db) {
        this.db = db;
    }

    public void insert(UUID operator, String action, UUID subject, String details) {
        db.sql("""
                INSERT INTO rgs.operator_events (operator_id, action, subject_id, details)
                VALUES (?, ?, ?, ?::jsonb)
                """).params(operator, action, subject, details).update();
    }

    public List<OperatorEvent> list(UUID operator, int limit, long before) {
        return db.sql("""
                SELECT id, action, subject_id, details, created_at FROM rgs.operator_events
                WHERE operator_id = ? AND (? = 0 OR id < ?)
                ORDER BY id DESC LIMIT ?
                """).params(operator, before, before, limit).query((rs, n) -> {
            Struct.Builder details = Struct.newBuilder();
            try {
                JsonFormat.parser().merge(rs.getString("details"), details);
            }
            catch (InvalidProtocolBufferException error) {
                throw new SQLException("Invalid stored operator event details", error);
            }
            return OperatorEvent.newBuilder()
                .setId(rs.getLong("id"))
                .setAction(rs.getString("action"))
                .setSubjectId(rs.getString("subject_id"))
                .setDetails(details)
                .setCreatedAt(ProtoTime.from(rs.getObject("created_at", OffsetDateTime.class)))
                .build();
        }).list();
    }

}
